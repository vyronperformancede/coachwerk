-- Kühlschrank-Rezept (KI): Foto von Kühlschrank/Vorrat → Zutaten erkennen → Rezepte, die zu den restlichen Makros des Tages passen.
-- Standardmäßig AUS. Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.fridge_ai' (Super-Admin)
--   3. Funktion 'fridge_ai' im Tarif (Coach- oder Nutzer-Tarif) bzw. als individuelle Freischaltung, zusammen mit 'nutrition'
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Ausdrückliche, widerrufbare Einwilligung der Person (consent kind 'ai_fridge_recipe')
--   6. Monatliches Limit je Person (system_settings 'ai.fridge_recipe' → monthly_limit, Standard 20)
-- Es wird weder das Foto noch das KI-Ergebnis gespeichert; gezählt wird nur Organisation, Person und Zeitpunkt.
-- Der Filter liegt bewusst NICHT in private.org_entitlements (andere Module ändern diese Funktion parallel),
-- sondern in private.fridge_recipe_status – Tarif-Seiten blenden die Funktion aus, solange kein Tarif sie enthält.

insert into public.feature_flags (key, description, enabled) values
  ('module.fridge_ai', 'Kühlschrank-Rezept per KI (erst nach Kostenfreigabe aktivieren)', false)
on conflict (key) do nothing;

insert into public.system_settings (key, value) values ('ai.fridge_recipe', '{"monthly_limit": 20}'::jsonb)
on conflict (key) do nothing;

-- Zählung je Person (nur Zeitpunkt; kein Inhalt). Kein direkter Zugriff, nur über die Funktionen unten.
create table public.fridge_recipe_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index fridge_recipe_usage_user_month on public.fridge_recipe_usage (user_id, created_at);
create index fridge_recipe_usage_org on public.fridge_recipe_usage (organization_id, created_at);
alter table public.fridge_recipe_usage enable row level security;
-- Super-Admin darf auswerten (Kostenkontrolle); sonst niemand direkt
create policy fridge_recipe_usage_admin_read on public.fridge_recipe_usage for select to authenticated using (private.is_super_admin());

-- Einwilligungsart ergänzen (bestehende Arten bleiben erhalten, auch wenn andere Migrationen sie parallel erweitern)
do $$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
  where conrelid = 'public.consent_documents'::regclass and conname = 'consent_documents_kind_check';
  if def is not null and position('ai_fridge_recipe' in def) = 0 then
    execute 'alter table public.consent_documents drop constraint consent_documents_kind_check';
    execute 'alter table public.consent_documents add constraint consent_documents_kind_check '
      || replace(def, 'ARRAY[', 'ARRAY[''ai_fridge_recipe''::text, ');
  end if;
end $$;

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_fridge_recipe', 1, 'Kühlschrank-Rezept (KI)',
   'Ich willige ein, dass Fotos von meinem Kühlschrank oder Vorrat, die ich selbst für das Kühlschrank-Rezept aufnehme, zusammen mit '
   || 'selbst eingetippten Zutaten, meinen restlichen Tageswerten (Kalorien, Eiweiß, Kohlenhydrate, Fett) und meinen gewählten Wünschen '
   || '(z. B. vegetarisch, Zubereitungszeit) an den KI-Dienst Anthropic (Claude) übertragen werden, damit Zutaten erkannt, passende '
   || 'Rezepte vorgeschlagen und deren Nährwerte geschätzt werden. Name, E-Mail-Adresse und andere Kontodaten werden nicht übertragen; '
   || 'auf dem Foto sichtbare Angaben (z. B. Etiketten, Notizen, Personen) können enthalten sein. Die Rezepte und Nährwerte sind '
   || 'Schätzungen und keine Ernährungs- oder Gesundheitsberatung, ohne Zusagen zu Allergenen oder Haltbarkeit. Fotos und Ergebnisse '
   || 'werden nicht gespeichert; ins Tagebuch kommt nur, was ich selbst eintrage. Die Verarbeitung kann in den USA stattfinden '
   || '(EU-Standardvertragsklauseln). Der Anbieter verwendet die Daten nicht zum Training. Die Einwilligung ist freiwillig und '
   || 'jederzeit in den Einstellungen widerrufbar.',
   false, now())
on conflict do nothing;

-- Status für eine Person in einer Organisation (intern)
create or replace function private.fridge_recipe_status(p_org uuid, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e jsonb; v_reason text; v_limit int; v_used int; v_consent boolean;
begin
  e := private.org_entitlements(p_org);
  select coalesce((value ->> 'monthly_limit')::int, 20) into v_limit from public.system_settings where key = 'ai.fridge_recipe';
  v_limit := coalesce(v_limit, 20);
  if not exists (select 1 from public.feature_flags ff where ff.key = 'module.fridge_ai' and ff.enabled) then v_reason := 'off';
  elsif not ((e -> 'features') ? 'fridge_ai' and (e -> 'features') ? 'nutrition') then v_reason := 'off';
  elsif coalesce(e ->> 'status', '') in ('trialing', 'expired') then v_reason := 'trial';
  elsif not coalesce((e ->> 'active')::boolean, false) then v_reason := 'off';
  end if;
  select count(*) into v_used from public.fridge_recipe_usage where user_id = p_user and created_at >= date_trunc('month', now());
  select exists (
    select 1 from public.consent_records r join public.consent_documents d on d.id = r.consent_document_id
    where r.user_id = p_user and d.kind = 'ai_fridge_recipe' and d.organization_id is null and r.granted and r.withdrawn_at is null
  ) into v_consent;
  return jsonb_build_object('available', v_reason is null, 'reason', v_reason, 'consent', v_consent, 'used', v_used, 'limit', v_limit);
end $$;

-- Eigener Status (Kunde/Selbst-Tracker der Organisation)
create or replace function public.my_fridge_recipe_status(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.fridge_recipe_status(p_org, (select auth.uid()));
end $$;
revoke execute on function public.my_fridge_recipe_status(uuid) from public, anon;
grant execute on function public.my_fridge_recipe_status(uuid) to authenticated;

-- Einen Vorschlag verbrauchen (nur Systemprozesse nach eigener Prüfung; prüft alles erneut und zählt atomar)
create or replace function public.fridge_recipe_consume(p_org uuid, p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('fridge_recipe:' || p_user::text, 0));
  s := private.fridge_recipe_status(p_org, p_user);
  if not (s ->> 'available')::boolean then return coalesce(s ->> 'reason', 'off'); end if;
  if not (s ->> 'consent')::boolean then return 'no_consent'; end if;
  if (s ->> 'used')::int >= (s ->> 'limit')::int then return 'limit'; end if;
  insert into public.fridge_recipe_usage (organization_id, user_id) values (p_org, p_user);
  return 'ok';
end $$;
revoke execute on function public.fridge_recipe_consume(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fridge_recipe_consume(uuid, uuid) to service_role;
