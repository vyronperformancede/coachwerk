-- Coach-Marktplatz, Stufe 1 (Konzept vom 11.12.2026): Kontoart und persönlicher Bereich für Selbst-Tracker.
-- * profiles.account_type: 'coach' oder 'self' (NULL = eingeladene Kunden / Bestandskonten ohne Auswahl).
-- * profiles.public_code: lesbare Kurzkennung (A1-XXXX-XXXX) für spätere Coach-Freigaben; interne IDs werden nie gezeigt.
-- * organizations.kind: 'personal' = unsichtbarer persönlicher Bereich eines Selbst-Trackers (Nutzer ist dort Kunde von sich selbst).
--   Alle Tracking-Module (client_id) funktionieren dadurch unverändert.
-- * Registrierung als Selbst-Tracker nur, wenn der globale Schalter signup.self_tracking aktiv ist (Standard aus).
-- * Bis Stufe 2 (Nutzer-Tarife) erhalten persönliche Bereiche feste, vorläufige Tracking-Rechte.

-- ---------------------------------------------------------------------
-- Profile: Kontoart + Kurzkennung
-- ---------------------------------------------------------------------
alter table public.profiles add column account_type text check (account_type in ('coach', 'self'));
alter table public.profiles add column public_code text unique check (public_code ~ '^A1-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$');

create or replace function private.generate_public_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v text;
  i int;
begin
  loop
    v := '';
    for i in 1..8 loop
      v := v || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    v := 'A1-' || substr(v, 1, 4) || '-' || substr(v, 5, 4);
    exit when not exists (select 1 from public.profiles where public_code = v);
  end loop;
  return v;
end $$;

update public.profiles set public_code = private.generate_public_code() where public_code is null;
alter table public.profiles alter column public_code set not null;

-- Bestandskonten mit Teamrolle sind Coach-Konten
update public.profiles p set account_type = 'coach'
where account_type is null and exists (
  select 1 from public.organization_members m where m.user_id = p.id and m.role not in ('client', 'prospect'));

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
  for each row execute function private.protect_columns('id', 'account_locked_at', 'is_adult_confirmed', 'account_type', 'public_code');

-- ---------------------------------------------------------------------
-- Organisationen: Art
-- ---------------------------------------------------------------------
alter table public.organizations add column kind text not null default 'coach' check (kind in ('coach', 'personal'));
create index organizations_personal_owner_idx on public.organizations (created_by) where kind = 'personal';
create unique index organizations_one_personal_per_user on public.organizations (created_by) where kind = 'personal';

drop trigger if exists organizations_protect on public.organizations;
create trigger organizations_protect before update on public.organizations
  for each row execute function private.protect_columns('id', 'status', 'is_demo', 'created_by', 'slug', 'kind');

-- Globaler Schalter (Super-Admin → System): Registrierung als Selbst-Tracker anbieten
insert into public.feature_flags (key, description, enabled)
values ('signup.self_tracking', 'Registrierung als Selbst-Tracker (persönlicher Bereich ohne Coach) anbieten', false)
on conflict (key) do nothing;

create or replace function private.self_tracking_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'signup.self_tracking'), false);
$$;

-- Öffentlich lesbar (Registrierungsseite ohne Anmeldung): nur der Schalterzustand
create or replace function public.self_tracking_signup_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.self_tracking_enabled();
$$;
revoke all on function public.self_tracking_signup_enabled() from public;
grant execute on function public.self_tracking_signup_enabled() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Neue Benutzer: Kontoart aus den Metadaten ('self' nur bei aktivem Schalter), Kurzkennung immer
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_type text := new.raw_user_meta_data ->> 'account_type';
begin
  if v_type = 'self' and not private.self_tracking_enabled() then v_type := null; end if;
  if v_type is distinct from 'self' and v_type is distinct from 'coach' then v_type := null; end if;
  insert into public.profiles (id, full_name, locale, account_type, public_code)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' in ('en', 'tr') then new.raw_user_meta_data ->> 'locale' else 'de' end,
    v_type,
    private.generate_public_code()
  );
  if coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false) then
    insert into public.consent_records (user_id, organization_id, consent_document_id, granted, source)
    select new.id, null, d.id, true, 'signup'
    from public.consent_documents d
    where d.organization_id is null and d.kind in ('terms', 'privacy') and d.published_at is not null
      and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Persönliche Bereiche: keine Coach-Testphase, keine Coach-Automatisierungen
-- ---------------------------------------------------------------------
create or replace function private.start_trial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cfg jsonb; v_plan uuid;
begin
  if new.kind = 'personal' then return new; end if;
  select value into v_cfg from public.system_settings where key = 'billing.trial';
  select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'business');
  if v_plan is null then return new; end if;
  insert into public.subscriptions (organization_id, plan_id, status, trial_end)
  values (new.id, v_plan, 'trialing', now() + make_interval(days => coalesce((v_cfg ->> 'days')::int, 7)))
  on conflict (organization_id) do nothing;
  return new;
end $$;

create or replace function private.organizations_seed_automations()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'personal' then return new; end if;
  perform private.seed_automations(new.id);
  return new;
end $$;

-- Vorläufige Rechte persönlicher Bereiche (bis Stufe 2 die Nutzer-Tarife einführt).
-- Der bisherige Tarif-Rechner bleibt unverändert und wird für alle anderen Organisationen weiter genutzt.
alter function private.org_entitlements(uuid) rename to org_entitlements_plan;

create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.organizations where id = p_org and kind = 'personal')
     and not exists (select 1 from public.subscriptions where organization_id = p_org) then
    return jsonb_build_object('active', true, 'status', 'personal', 'personal', true,
      'features', '["nutrition"]'::jsonb,
      'maxActiveClients', 1, 'unlimitedClients', false, 'maxStaff', 0, 'unlimitedStaff', false,
      'storageMb', 500, 'unlimitedStorage', false, 'videoStorageMb', 0, 'unlimitedVideoStorage', false,
      'aiRequestsMonth', 0, 'unlimitedAiRequests', false, 'apiRequestsDay', 0, 'unlimitedApiRequests', false);
  end if;
  return private.org_entitlements_plan(p_org);
end $$;
revoke all on function private.org_entitlements(uuid) from public, anon;
grant execute on function private.org_entitlements(uuid) to authenticated, service_role;
revoke all on function private.org_entitlements_plan(uuid) from public, anon;
grant execute on function private.org_entitlements_plan(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Selbst-Tracker legen keine Coach-Organisation an (Entscheidung: kein Doppelkonto Coach + Nutzer)
-- ---------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_slug text, p_focus text[] default '{}', p_timezone text default 'Europe/Berlin', p_locale text default 'de')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if exists (select 1 from public.profiles where id = (select auth.uid()) and account_type = 'self') then
    raise exception 'account_type_self' using errcode = '42501';
  end if;
  insert into public.organizations (name, slug, focus_areas, timezone, locale, created_by)
  values (p_name, lower(p_slug), coalesce(p_focus, '{}'), p_timezone, p_locale, (select auth.uid()))
  returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role) values (v_org, (select auth.uid()), 'owner');
  update public.profiles set account_type = 'coach' where id = (select auth.uid()) and account_type is null;
  perform private.write_audit(v_org, 'organization.created', 'organization', v_org::text);
  return v_org;
end $$;
revoke all on function public.create_organization from public, anon;
grant execute on function public.create_organization to authenticated;

-- ---------------------------------------------------------------------
-- Persönlichen Bereich anlegen (idempotent): Organisation 'personal' + Mitgliedschaft als Kunde + eigene Kundenakte
-- ---------------------------------------------------------------------
create or replace function public.create_personal_workspace()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles;
  v_org uuid;
  v_email text;
  v_first text;
  v_last text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null or v_profile.account_type is distinct from 'self' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select id into v_org from public.organizations where created_by = v_uid and kind = 'personal';
  if v_org is not null then return v_org; end if;
  if exists (select 1 from public.organization_members where user_id = v_uid and role not in ('client', 'prospect')) then
    raise exception 'account_type_conflict' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 77));
  select id into v_org from public.organizations where created_by = v_uid and kind = 'personal';
  if v_org is not null then return v_org; end if;

  v_org := gen_random_uuid();
  insert into public.organizations (id, name, slug, kind, timezone, locale, created_by, onboarding_completed_at)
  values (v_org, case when char_length(btrim(v_profile.full_name)) >= 2 then left(btrim(v_profile.full_name), 120) else 'A-I-1' end,
          'p-' || substr(replace(v_org::text, '-', ''), 1, 12), 'personal',
          v_profile.timezone, v_profile.locale, v_uid, now());
  insert into public.organization_members (organization_id, user_id, role) values (v_org, v_uid, 'client');

  select email into v_email from auth.users where id = v_uid;
  v_first := coalesce(nullif(split_part(btrim(v_profile.full_name), ' ', 1), ''), 'Ich');
  v_last := btrim(substr(btrim(v_profile.full_name), length(split_part(btrim(v_profile.full_name), ' ', 1)) + 1));
  insert into public.clients (organization_id, user_id, status, first_name, last_name, email, coaching_start, created_by)
  values (v_org, v_uid, 'active', left(v_first, 80), left(coalesce(v_last, ''), 80), v_email, current_date, v_uid);

  perform private.write_audit(v_org, 'organization.personal_created', 'organization', v_org::text);
  return v_org;
end $$;
revoke all on function public.create_personal_workspace() from public, anon;
grant execute on function public.create_personal_workspace() to authenticated;

-- ---------------------------------------------------------------------
-- Selbst-Tracker pflegen ihre Gewohnheiten selbst (im persönlichen Bereich gibt es keinen Coach)
-- ---------------------------------------------------------------------
create or replace function private.is_self_tracked_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    join public.organizations o on o.id = c.organization_id and o.status = 'active' and o.kind = 'personal'
    where c.id = p_client and c.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_self_tracked_client(uuid) from public, anon;
grant execute on function private.is_self_tracked_client(uuid) to authenticated;

create policy habits_self_write on public.habits for all to authenticated
  using (private.is_self_tracked_client(client_id)) with check (private.is_self_tracked_client(client_id));
