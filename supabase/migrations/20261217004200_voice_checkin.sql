-- Sprach-Check-in: Der Kunde spricht seinen Check-in ein (Spracherkennung im Browser, es wird kein Audio an die
-- Plattform gesendet), die KI füllt aus dem Text die Fragen vor und schreibt eine kurze Zusammenfassung für den Coach.
-- Der Kunde prüft und ändert die Antworten selbst, bevor er einreicht.
-- Standardmäßig AUS. Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.ai_voice_checkin' (Super-Admin)
--   3. Funktion 'ai_voice_checkin' im Tarif bzw. als individuelle Freischaltung (Super-Admin in /admin/tarife)
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Aktivierung durch die Organisation (organization_ai_settings.voice_checkin_enabled, Bestätigung der Hinweise)
--   6. Ausdrückliche, widerrufbare Einwilligung des Kunden (consent kind 'ai_voice_checkin')
--   7. KI-Kontingent der Organisation (ai_consume_quota, Funktion 'voice_checkin')
-- Gespeichert werden nur der vom Kunden geprüfte Text und die Zusammenfassung (checkin_voice_notes), kein Audio.
-- Der Filter liegt bewusst NICHT in private.org_entitlements (andere Module ändern diese Funktion parallel).

insert into public.feature_flags (key, description, enabled) values
  ('module.ai_voice_checkin', 'Sprach-Check-in mit KI (erst nach Kostenfreigabe aktivieren)', false)
on conflict (key) do nothing;

alter table public.organization_ai_settings add column voice_checkin_enabled boolean not null default false;

-- Einwilligungsart + Text (Plattform, Version 1); bestehende Arten bleiben erhalten
do $$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
  where conrelid = 'public.consent_documents'::regclass and conname = 'consent_documents_kind_check';
  if def is not null and position('ai_voice_checkin' in def) = 0 then
    execute 'alter table public.consent_documents drop constraint consent_documents_kind_check';
    execute 'alter table public.consent_documents add constraint consent_documents_kind_check '
      || replace(def, 'ARRAY[', 'ARRAY[''ai_voice_checkin''::text, ');
  end if;
end $$;

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_voice_checkin', 1, 'Check-in per Sprache',
   'Ich willige ein, dass der Text meines eingesprochenen oder eingetippten Check-ins (einschließlich darin enthaltener Angaben, '
   || 'z. B. zu Gewicht, Schlaf, Training, Ernährung, Befinden oder Beschwerden) zusammen mit den Fragen meines Check-ins an den '
   || 'KI-Dienst Anthropic (Claude) übertragen wird, damit die Antworten vorausgefüllt und für meinen Coach kurz zusammengefasst werden. '
   || 'Die Spracherkennung übernimmt mein Browser; die Plattform erhält und speichert keine Tonaufnahme. Namen, E-Mail-Adressen, '
   || 'Telefonnummern und Links werden vorher durch Platzhalter ersetzt. Ich prüfe die vorausgefüllten Antworten selbst, bevor ich '
   || 'einreiche. Mein Coach sieht nach dem Einreichen meinen Text und die Zusammenfassung. Die Verarbeitung kann in den USA stattfinden '
   || '(EU-Standardvertragsklauseln). Der Anbieter verwendet die Daten nicht zum Training. Die Einwilligung ist freiwillig und jederzeit '
   || 'in den Einstellungen widerrufbar; ohne Einwilligung kann ich den Check-in wie gewohnt ausfüllen.',
   false, now())
on conflict do nothing;

-- Text und Zusammenfassung je Check-in (höchstens eine; neues Einsprechen ersetzt sie)
create table public.checkin_voice_notes (
  checkin_id uuid primary key references public.checkins (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  transcript text not null check (char_length(transcript) between 1 and 4000),
  summary text not null check (char_length(summary) <= 1500),
  points text[] not null default '{}' check (coalesce(array_length(points, 1), 0) <= 6),
  filled_keys text[] not null default '{}' check (coalesce(array_length(filled_keys, 1), 0) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checkin_voice_notes_client_idx on public.checkin_voice_notes (client_id);
alter table public.checkin_voice_notes enable row level security;
-- Kunde: eigene Notizen; Team: erst nach dem Einreichen (Entwürfe bleiben privat)
create policy checkin_voice_notes_select on public.checkin_voice_notes for select to authenticated using (
  private.is_own_client(client_id)
  or (private.can_staff_client_perm(client_id, 'checkins.manage')
      and exists (select 1 from public.checkins c where c.id = checkin_id and c.status <> 'open'))
);
-- Kunde kann sie verwerfen, solange der Check-in bearbeitbar ist
create policy checkin_voice_notes_delete on public.checkin_voice_notes for delete to authenticated using (
  private.is_own_client(client_id)
  and exists (select 1 from public.checkins c where c.id = checkin_id and c.status in ('open', 'submitted'))
);
-- Schreiben nur über public.voice_checkin_save (Systemprozess nach Prüfung)
create trigger checkin_voice_notes_touch before update on public.checkin_voice_notes for each row
  execute function private.touch_updated_at();

-- Grund, warum die Funktion für eine Organisation (noch) nicht verfügbar ist; null = verfügbar
create or replace function private.voice_checkin_reason(p_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare e jsonb;
begin
  if not exists (select 1 from public.feature_flags ff where ff.key = 'module.ai_voice_checkin' and ff.enabled) then return 'off'; end if;
  e := private.org_entitlements(p_org);
  if not coalesce((e -> 'features') ? 'ai_voice_checkin', false) then return 'off'; end if;
  if coalesce(e ->> 'status', '') in ('trialing', 'expired') then return 'trial'; end if;
  if not coalesce((e ->> 'active')::boolean, false) then return 'off'; end if;
  if not coalesce((select s.voice_checkin_enabled from public.organization_ai_settings s where s.organization_id = p_org), false) then
    return 'org_disabled';
  end if;
  return null;
end $$;

-- Hat die Person eingewilligt? (intern)
create or replace function private.voice_checkin_consent(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consent_records r join public.consent_documents d on d.id = r.consent_document_id
    where r.user_id = p_user and d.kind = 'ai_voice_checkin' and d.organization_id is null and r.granted and r.withdrawn_at is null
  )
$$;

-- Status für Teammitglieder (Einstellungen): off | trial | org_disabled | ready
create or replace function public.voice_checkin_status(p_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce(private.voice_checkin_reason(p_org), 'ready');
end $$;
revoke execute on function public.voice_checkin_status(uuid) from public, anon;
grant execute on function public.voice_checkin_status(uuid) to authenticated;

-- Für Kunden: Bietet der Coach den Sprach-Check-in an, und liegt die Einwilligung vor?
create or replace function public.my_voice_checkin_offer(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then return jsonb_build_object('offered', false, 'consent', false); end if;
  return jsonb_build_object('offered', private.voice_checkin_reason(p_org) is null,
                            'consent', private.voice_checkin_consent((select auth.uid())));
end $$;
revoke execute on function public.my_voice_checkin_offer(uuid) from public, anon;
grant execute on function public.my_voice_checkin_offer(uuid) to authenticated;

-- Eine Anfrage verbrauchen (nur Systemprozesse nach eigener Prüfung): prüft Check-in, Person, Schranken und zählt das Kontingent
create or replace function public.voice_checkin_consume(p_checkin uuid, p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_status public.checkin_status; v_reason text;
begin
  select c.organization_id, c.status into v_org, v_status
  from public.checkins c join public.clients cl on cl.id = c.client_id
  where c.id = p_checkin and cl.user_id = p_user;
  if v_org is null then return 'forbidden'; end if;
  if v_status not in ('open', 'submitted') then return 'locked'; end if;
  v_reason := private.voice_checkin_reason(v_org);
  if v_reason is not null then return v_reason; end if;
  if not private.voice_checkin_consent(p_user) then return 'no_consent'; end if;
  if not public.ai_consume_quota(v_org, 'voice_checkin') then return 'quota'; end if;
  return 'ok';
end $$;
revoke execute on function public.voice_checkin_consume(uuid, uuid) from public, anon, authenticated;
grant execute on function public.voice_checkin_consume(uuid, uuid) to service_role;

-- Text + Zusammenfassung speichern (nur Systemprozesse nach erfolgreicher KI-Antwort)
create or replace function public.voice_checkin_save(p_checkin uuid, p_user uuid, p_transcript text, p_summary text, p_points text[], p_filled text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_client uuid;
begin
  select c.organization_id, c.client_id into v_org, v_client
  from public.checkins c join public.clients cl on cl.id = c.client_id
  where c.id = p_checkin and cl.user_id = p_user and c.status in ('open', 'submitted');
  if v_org is null then return false; end if;
  insert into public.checkin_voice_notes (checkin_id, organization_id, client_id, transcript, summary, points, filled_keys)
  values (p_checkin, v_org, v_client, p_transcript, p_summary, coalesce(p_points, '{}'), coalesce(p_filled, '{}'))
  on conflict (checkin_id) do update set transcript = excluded.transcript, summary = excluded.summary,
    points = excluded.points, filled_keys = excluded.filled_keys;
  return true;
end $$;
revoke execute on function public.voice_checkin_save(uuid, uuid, text, text, text[], text[]) from public, anon, authenticated;
grant execute on function public.voice_checkin_save(uuid, uuid, text, text, text[], text[]) to service_role;

-- Öffentliche Seiten bewerben die Funktion erst, wenn sie freigeschaltet und in einem buchbaren Tarif ist
create or replace function public.voice_checkin_advertised()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feature_flags where key = 'module.ai_voice_checkin' and enabled)
     and exists (select 1 from public.subscription_plans p where p.is_public and p.archived_at is null and 'ai_voice_checkin' = any (p.features));
$$;
revoke all on function public.voice_checkin_advertised() from public;
grant execute on function public.voice_checkin_advertised() to anon, authenticated;
