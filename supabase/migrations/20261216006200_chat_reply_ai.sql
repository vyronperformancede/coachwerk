-- KI-Antwortvorschläge im Coach-Chat („im eigenen Stil“). Standardmäßig AUS.
-- Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.ai_chat_reply' (Super-Admin)
--   3. Funktion 'ai_chat_reply' im Tarif (Super-Admin in /admin/tarife) bzw. als individuelle Freischaltung
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Aktivierung durch die Organisation (organization_ai_settings.chat_replies_enabled, mit Bestätigung der Hinweise)
--   6. Ausdrückliche, widerrufbare Einwilligung des Kunden (consent kind 'ai_chat_reply')
--   7. KI-Kontingent der Organisation (ai_consume_quota, Funktion 'message_draft')
-- Vorschläge werden nur in das Eingabefeld übernommen – gesendet wird erst nach Klick des Coaches.
-- Ein- und Ausgaben werden nicht gespeichert; gezählt wird nur Funktion + Zeitpunkt (ai_usage_events).
-- Der Filter liegt bewusst NICHT in private.org_entitlements (andere Module ändern diese Funktion parallel),
-- sondern in private.chat_reply_state – Tarif-Seiten blenden die Funktion aus, solange kein Tarif sie enthält.

insert into public.feature_flags (key, description, enabled) values
  ('module.ai_chat_reply', 'KI-Antwortvorschläge im Coach-Chat (erst nach Kostenfreigabe aktivieren)', false)
on conflict (key) do nothing;

-- Aktivierung je Organisation (wer die Hinweise bestätigt hat, steht in changed_by/changed_at)
alter table public.organization_ai_settings add column chat_replies_enabled boolean not null default false;

-- Persönliche Stil-Hinweise je Teammitglied (optional, z. B. „duzt, kurze Sätze, Emojis sparsam“)
create table public.coach_reply_styles (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  notes text not null default '' check (char_length(notes) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
alter table public.coach_reply_styles enable row level security;
create policy coach_reply_styles_own_read on public.coach_reply_styles for select to authenticated
  using (user_id = (select auth.uid()) and private.has_permission(organization_id, 'messages.use'));
create policy coach_reply_styles_own_insert on public.coach_reply_styles for insert to authenticated
  with check (user_id = (select auth.uid()) and private.has_permission(organization_id, 'messages.use'));
create policy coach_reply_styles_own_update on public.coach_reply_styles for update to authenticated
  using (user_id = (select auth.uid()) and private.has_permission(organization_id, 'messages.use'))
  with check (user_id = (select auth.uid()) and private.has_permission(organization_id, 'messages.use'));
create policy coach_reply_styles_own_delete on public.coach_reply_styles for delete to authenticated
  using (user_id = (select auth.uid()));
create trigger coach_reply_styles_protect before update on public.coach_reply_styles for each row
  execute function private.protect_columns('organization_id', 'user_id');
create trigger coach_reply_styles_touch before update on public.coach_reply_styles for each row
  execute function private.touch_updated_at();

-- Einwilligungsart ergänzen (bestehende Arten bleiben erhalten, auch wenn andere Migrationen sie parallel erweitern)
do $$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
  where conrelid = 'public.consent_documents'::regclass and conname = 'consent_documents_kind_check';
  if def is not null and position('ai_chat_reply' in def) = 0 then
    execute 'alter table public.consent_documents drop constraint consent_documents_kind_check';
    execute 'alter table public.consent_documents add constraint consent_documents_kind_check '
      || replace(def, 'ARRAY[', 'ARRAY[''ai_chat_reply''::text, ');
  end if;
end $$;

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_chat_reply', 1, 'KI-Antwortvorschläge im Chat',
   'Ich willige ein, dass die letzten Textnachrichten zwischen mir und meinem Coach (einschließlich darin enthaltener Angaben, '
   || 'z. B. zu Training, Ernährung oder Befinden) an den KI-Dienst Anthropic (Claude) übertragen werden, damit meinem Coach '
   || 'Antwortvorschläge in seinem Schreibstil angezeigt werden. Die Nachrichten meines Coaches aus unserem Chat dürfen dafür auch '
   || 'als Stilbeispiele für Antworten an andere Kunden dienen. Name, E-Mail-Adresse, Telefonnummer und Links werden vorher durch '
   || 'Platzhalter ersetzt; Fotos, Videos, Dateien und Sprachnachrichten werden nicht übertragen. Die Verarbeitung kann in den USA '
   || 'stattfinden (EU-Standardvertragsklauseln). Der Anbieter verwendet die Daten nicht zum Training; Vorschläge werden nicht '
   || 'gespeichert. Mein Coach prüft jeden Vorschlag selbst, es wird nichts automatisch gesendet. Die Einwilligung ist freiwillig '
   || 'und jederzeit in den Einstellungen widerrufbar.',
   false, now())
on conflict do nothing;

-- Zustand der Funktion für eine Organisation (intern): off | trial | org_disabled | ready
create or replace function private.chat_reply_state(p_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare e jsonb;
begin
  if not exists (select 1 from public.feature_flags ff where ff.key = 'module.ai_chat_reply' and ff.enabled) then return 'off'; end if;
  e := private.org_entitlements(p_org);
  if not coalesce((e -> 'features') ? 'ai_chat_reply', false) then return 'off'; end if;
  if coalesce(e ->> 'status', '') in ('trialing', 'expired') then return 'trial'; end if;
  if not coalesce((e ->> 'active')::boolean, false) then return 'off'; end if;
  if not exists (select 1 from public.organization_ai_settings s where s.organization_id = p_org and s.chat_replies_enabled) then
    return 'org_disabled';
  end if;
  return 'ready';
end $$;

-- Status für Teammitglieder (Chat, Einstellungen)
create or replace function public.chat_reply_status(p_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission(p_org, 'messages.use') then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.chat_reply_state(p_org);
end $$;
revoke execute on function public.chat_reply_status(uuid) from public, anon;
grant execute on function public.chat_reply_status(uuid) to authenticated;

-- Für Kunden: wird um Einwilligung gebeten? (nur wenn der Coach die Funktion nutzt) und liegt sie vor?
create or replace function public.my_chat_reply_consent_offer(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'offered', private.chat_reply_state(p_org) = 'ready',
    'consent', exists (
      select 1 from public.consent_records r join public.consent_documents d on d.id = r.consent_document_id
      where r.user_id = (select auth.uid()) and d.kind = 'ai_chat_reply' and d.organization_id is null and r.granted and r.withdrawn_at is null
    ));
end $$;
revoke execute on function public.my_chat_reply_consent_offer(uuid) from public, anon;
grant execute on function public.my_chat_reply_consent_offer(uuid) to authenticated;

-- Welche dieser Kunden haben eingewilligt? (nur Kunden, auf die die Person mit Nachrichtenrecht Zugriff hat)
create or replace function public.chat_reply_consented_clients(p_clients uuid[])
returns setof uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(array_length(p_clients, 1), 0) > 500 then raise exception 'too_many' using errcode = '22023'; end if;
  return query
    select c.id from public.clients c
    where c.id = any (p_clients) and c.user_id is not null
      and private.can_staff_client_perm(c.id, 'messages.use')
      and exists (
        select 1 from public.consent_records r join public.consent_documents d on d.id = r.consent_document_id
        where r.user_id = c.user_id and d.kind = 'ai_chat_reply' and d.organization_id is null and r.granted and r.withdrawn_at is null
      );
end $$;
revoke execute on function public.chat_reply_consented_clients(uuid[]) from public, anon;
grant execute on function public.chat_reply_consented_clients(uuid[]) to authenticated;

-- Öffentliche Seiten (Startseite, /funktionen) bewerben die Funktion erst, wenn sie freigeschaltet und in einem buchbaren Tarif ist
create or replace function public.chat_reply_advertised()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feature_flags where key = 'module.ai_chat_reply' and enabled)
     and exists (select 1 from public.subscription_plans p where p.is_public and p.archived_at is null and 'ai_chat_reply' = any (p.features));
$$;
revoke all on function public.chat_reply_advertised() from public;
grant execute on function public.chat_reply_advertised() to anon, authenticated;
