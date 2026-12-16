-- Speisekarten-Scanner (KI): Foto der Restaurant-Speisekarte → Gerichte, die am besten zu den restlichen Makros des Tages passen.
-- Standardmäßig AUS. Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.menu_ai' (Super-Admin)
--   3. Funktion 'menu_ai' im Tarif (Coach- oder Nutzer-Tarif) bzw. als individuelle Freischaltung, zusammen mit 'nutrition'
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Ausdrückliche, widerrufbare Einwilligung der Person (consent kind 'ai_menu_scan')
--   6. Monatliches Limit je Person (system_settings 'ai.menu_scan' → monthly_limit, Standard 20)
-- Es wird weder das Foto noch das KI-Ergebnis gespeichert; gezählt wird nur Organisation, Person und Zeitpunkt.
-- Der Filter liegt bewusst NICHT in private.org_entitlements (andere Module ändern diese Funktion parallel),
-- sondern in private.menu_scan_status – Tarif-Seiten blenden die Funktion aus, solange kein Tarif sie enthält.

insert into public.feature_flags (key, description, enabled) values
  ('module.menu_ai', 'Speisekarten-Scanner per KI (erst nach Kostenfreigabe aktivieren)', false)
on conflict (key) do nothing;

insert into public.system_settings (key, value) values ('ai.menu_scan', '{"monthly_limit": 20}'::jsonb)
on conflict (key) do nothing;

-- Zählung je Person (nur Zeitpunkt; kein Inhalt). Kein direkter Zugriff, nur über die Funktionen unten.
create table public.menu_scan_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index menu_scan_usage_user_month on public.menu_scan_usage (user_id, created_at);
create index menu_scan_usage_org on public.menu_scan_usage (organization_id, created_at);
alter table public.menu_scan_usage enable row level security;
-- Super-Admin darf auswerten (Kostenkontrolle); sonst niemand direkt
create policy menu_scan_usage_admin_read on public.menu_scan_usage for select to authenticated using (private.is_super_admin());

-- Einwilligungsart + Text (Plattform, Version 1)
alter table public.consent_documents drop constraint if exists consent_documents_kind_check;
alter table public.consent_documents add constraint consent_documents_kind_check
  check (kind in ('terms', 'consumer_terms', 'privacy', 'health_data', 'progress_photos', 'marketing_photos', 'ai_processing', 'ai_lab_import', 'ai_menu_scan', 'vialwerk_link', 'custom'));

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_menu_scan', 1, 'Speisekarten-Scanner (KI)',
   'Ich willige ein, dass Fotos von Speisekarten, die ich selbst für den Speisekarten-Scanner aufnehme, zusammen mit meinen restlichen '
   || 'Tageswerten (Kalorien, Eiweiß, Kohlenhydrate, Fett) und meinen gewählten Wünschen (z. B. vegetarisch) an den KI-Dienst Anthropic (Claude) '
   || 'übertragen werden, damit passende Gerichte vorgeschlagen und deren Nährwerte geschätzt werden. Name, E-Mail-Adresse und andere Kontodaten '
   || 'werden nicht übertragen; auf dem Foto sichtbare Angaben (z. B. Personen im Hintergrund) können enthalten sein. '
   || 'Die Nährwerte sind Schätzungen und keine Ernährungs- oder Gesundheitsberatung. Fotos und Ergebnisse werden nicht gespeichert; '
   || 'ins Tagebuch kommt nur, was ich selbst eintrage. Die Verarbeitung kann in den USA stattfinden (EU-Standardvertragsklauseln). '
   || 'Der Anbieter verwendet die Daten nicht zum Training. Die Einwilligung ist freiwillig und jederzeit in den Einstellungen widerrufbar.',
   false, now())
on conflict do nothing;

-- Status für die angemeldete Person in einer Organisation (intern)
create or replace function private.menu_scan_status(p_org uuid, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e jsonb; v_reason text; v_limit int; v_used int; v_consent boolean;
begin
  e := private.org_entitlements(p_org);
  select coalesce((value ->> 'monthly_limit')::int, 20) into v_limit from public.system_settings where key = 'ai.menu_scan';
  v_limit := coalesce(v_limit, 20);
  if not exists (select 1 from public.feature_flags ff where ff.key = 'module.menu_ai' and ff.enabled) then v_reason := 'off';
  elsif not ((e -> 'features') ? 'menu_ai' and (e -> 'features') ? 'nutrition') then v_reason := 'off';
  elsif coalesce(e ->> 'status', '') in ('trialing', 'expired') then v_reason := 'trial';
  elsif not coalesce((e ->> 'active')::boolean, false) then v_reason := 'off';
  end if;
  select count(*) into v_used from public.menu_scan_usage where user_id = p_user and created_at >= date_trunc('month', now());
  select exists (
    select 1 from public.consent_records r join public.consent_documents d on d.id = r.consent_document_id
    where r.user_id = p_user and d.kind = 'ai_menu_scan' and d.organization_id is null and r.granted and r.withdrawn_at is null
  ) into v_consent;
  return jsonb_build_object('available', v_reason is null, 'reason', v_reason, 'consent', v_consent, 'used', v_used, 'limit', v_limit);
end $$;

-- Eigener Status (Kunde/Selbst-Tracker der Organisation)
create or replace function public.my_menu_scan_status(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.menu_scan_status(p_org, (select auth.uid()));
end $$;
revoke execute on function public.my_menu_scan_status(uuid) from public, anon;
grant execute on function public.my_menu_scan_status(uuid) to authenticated;

-- Einen Scan verbrauchen (nur Systemprozesse nach eigener Prüfung; prüft alles erneut und zählt atomar)
create or replace function public.menu_scan_consume(p_org uuid, p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('menu_scan:' || p_user::text, 0));
  s := private.menu_scan_status(p_org, p_user);
  if not (s ->> 'available')::boolean then return coalesce(s ->> 'reason', 'off'); end if;
  if not (s ->> 'consent')::boolean then return 'no_consent'; end if;
  if (s ->> 'used')::int >= (s ->> 'limit')::int then return 'limit'; end if;
  insert into public.menu_scan_usage (organization_id, user_id) values (p_org, p_user);
  return 'ok';
end $$;
revoke execute on function public.menu_scan_consume(uuid, uuid) from public, anon, authenticated;
grant execute on function public.menu_scan_consume(uuid, uuid) to service_role;
