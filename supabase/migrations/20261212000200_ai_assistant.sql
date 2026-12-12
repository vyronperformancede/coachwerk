-- KI-Assistent für Check-ins (Business-Tarif). Standardmäßig AUS.
-- Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY (Anbieter eingerichtet, Kosten freigegeben)
--   2. Globaler Schalter feature_flags 'module.ai_assistant' (Super-Admin)
--   3. Funktion 'ai_assistant' im Tarif (Super-Admin in /admin/tarife) bzw. als individuelle Freischaltung
--   4. Kein Testzeitraum (Kostenschutz: Testorganisationen erhalten die Funktion nicht)
--   5. Aktivierung durch die Organisation (Bestätigung der Datenschutzhinweise)
--   6. Ausdrückliche, widerrufbare Einwilligung des Kunden (Art. 9 Abs. 2 lit. a DSGVO, Gesundheitsdaten)
-- Ergebnisse sind nur Entwürfe; es wird nichts automatisch gesendet und keine Ein-/Ausgabe gespeichert.

insert into public.feature_flags (key, description, enabled) values
  ('module.ai_assistant', 'KI-Assistent für Check-ins (erst nach Kostenfreigabe und Datenschutzprüfung aktivieren)', false)
on conflict (key) do nothing;

-- Ansprüche: 'ai_assistant' nur mit globalem Schalter und nicht im Testzeitraum
create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e jsonb;
begin
  e := private.org_entitlements_plan(p_org)
    || jsonb_build_object('personal', exists (select 1 from public.organizations where id = p_org and kind = 'personal'));
  if (e -> 'features') ? 'ai_assistant' and (
       coalesce(e ->> 'status', '') = 'trialing'
       or not exists (select 1 from public.feature_flags ff where ff.key = 'module.ai_assistant' and ff.enabled)) then
    e := jsonb_set(e, '{features}', coalesce((select jsonb_agg(f) from jsonb_array_elements(e -> 'features') f where f <> to_jsonb('ai_assistant'::text)), '[]'::jsonb));
  end if;
  return e;
end $$;

-- Aktivierung je Organisation (mit Nachweis, wer die Hinweise bestätigt hat)
create table public.organization_ai_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default false,
  terms_version int not null default 1 check (terms_version > 0),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default now()
);
alter table public.organization_ai_settings enable row level security;
-- Lesen: alle Mitglieder (Kunden sehen so, ob sie um Einwilligung gebeten werden)
create policy organization_ai_settings_read on public.organization_ai_settings for select to authenticated
  using (private.is_org_member(organization_id));
create policy organization_ai_settings_insert on public.organization_ai_settings for insert to authenticated
  with check (private.has_permission(organization_id, 'organization.manage') and changed_by = (select auth.uid()));
create policy organization_ai_settings_update on public.organization_ai_settings for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage'))
  with check (private.has_permission(organization_id, 'organization.manage') and changed_by = (select auth.uid()));

create trigger organization_ai_settings_protect before update on public.organization_ai_settings for each row
  execute function private.protect_columns('organization_id');

-- Einwilligungstext (Plattform, Version 1)
insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_processing', 1, 'KI-gestützte Auswertung von Check-ins',
   'Ich willige ein, dass die Antworten meiner Check-ins (einschließlich Gesundheitsangaben wie Gewicht, Schlaf, Energie, Beschwerden) '
   || 'sowie zusammengefasste Trainings-, Ernährungs- und Gewohnheitsdaten der letzten Wochen zur Erstellung von Entwürfen für meinen Coach '
   || 'an den KI-Dienst Anthropic (Claude) übertragen werden. Name, E-Mail, Telefonnummer und Links werden vorher durch Platzhalter ersetzt; '
   || 'Fotos und Dateien werden nicht übertragen. Die Verarbeitung kann in den USA stattfinden (EU-Standardvertragsklauseln). '
   || 'Der Anbieter verwendet die Daten nicht zum Training. Die Entwürfe prüft mein Coach immer selbst; es wird nichts automatisch gesendet. '
   || 'Die Einwilligung ist freiwillig und jederzeit in den Einstellungen widerrufbar.',
   false, now())
on conflict do nothing;

-- Hat der Kunde der KI-Auswertung zugestimmt? (nur für Teammitglieder mit Check-in-Recht für diesen Kunden)
create or replace function public.client_ai_consent(p_client uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_staff_client_perm(p_client, 'checkins.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return exists (
    select 1 from public.clients c
    join public.consent_records r on r.user_id = c.user_id
    join public.consent_documents d on d.id = r.consent_document_id
    where c.id = p_client and c.user_id is not null and d.kind = 'ai_processing' and d.organization_id is null
      and r.granted and r.withdrawn_at is null
  );
end $$;
revoke execute on function public.client_ai_consent(uuid) from public, anon;
grant execute on function public.client_ai_consent(uuid) to authenticated;

-- Kostenschutz: monatliches Kontingent (nur, wo noch keins gesetzt ist; im Super-Admin änderbar)
update public.subscription_plans set ai_requests_month = 300 where key = 'business' and ai_requests_month is null;
update public.subscription_plans set ai_requests_month = 1000 where key = 'enterprise' and ai_requests_month is null;
