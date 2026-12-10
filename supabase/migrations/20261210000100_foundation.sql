-- =====================================================================
-- Coachwerk by VYRON – Fundament: Profile, Organisationen, Rollen,
-- Berechtigungen, Audit, Einwilligungen, Systemeinstellungen.
--
-- Grundprinzip Mandantentrennung:
--   * Jede mandantenbezogene Tabelle trägt organization_id.
--   * Zugriff wird ausschließlich über RLS-Policies + SECURITY DEFINER
--     Hilfsfunktionen (private-Schema) entschieden.
--   * Super-Admins haben KEINEN pauschalen Zugriff auf Mandantendaten.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.org_role as enum (
  'owner',            -- Organisationsinhaber
  'coach',            -- Coach
  'assistant_coach',  -- Assistenzcoach
  'staff',            -- Mitarbeiter (individuelle Rechte)
  'nutrition_coach',  -- Ernährungscoach
  'client',           -- Kunde/Athlet
  'prospect'          -- Interessent
);

create type public.member_status as enum ('invited', 'active', 'suspended', 'removed');
create type public.org_status as enum ('active', 'suspended', 'deleted');

-- ---------------------------------------------------------------------
-- Gemeinsame Trigger-Funktion für updated_at
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Schutz vor Mass Assignment: geschützte Spalten dürfen von API-Rollen
-- (anon/authenticated) nicht verändert werden. SECURITY-DEFINER-Funktionen
-- und service_role sind ausgenommen (current_user ist dann nicht authenticated).
-- Nutzung: create trigger ... before update ... execute function
--          private.protect_columns('spalte1', 'spalte2');
-- ---------------------------------------------------------------------
create or replace function private.protect_columns()
returns trigger language plpgsql as $$
declare col text; o jsonb; n jsonb;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  o := to_jsonb(old); n := to_jsonb(new);
  foreach col in array tg_argv loop
    if o -> col is distinct from n -> col then
      raise exception 'column_protected: %', col using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Profile (1:1 zu auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  display_name text check (char_length(display_name) <= 60),
  avatar_path text,
  locale text not null default 'de' check (locale in ('de', 'en')),
  timezone text not null default 'Europe/Berlin',
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  is_adult_confirmed boolean not null default false,
  account_locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Plattform-Betreiber (VYRON). Getrennt von profiles, damit niemand sich
-- per Profil-Update selbst zum Admin machen kann.
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Organisationen (Mandanten)
-- ---------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug extensions.citext not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$'),
  status public.org_status not null default 'active',
  focus_areas text[] not null default '{}',
  logo_path text,
  accent_color text check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  legal_name text,
  address_line1 text,
  postal_code text,
  city text,
  country text default 'DE',
  vat_id text,
  timezone text not null default 'Europe/Berlin',
  locale text not null default 'de' check (locale in ('de', 'en')),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  onboarding_completed_at timestamptz,
  onboarding_progress jsonb not null default '{}'::jsonb,
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_touch before update on public.organizations
  for each row execute function private.touch_updated_at();

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null,
  status public.member_status not null default 'active',
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id) where status = 'active';
create index organization_members_org_role_idx on public.organization_members (organization_id, role);
create trigger organization_members_touch before update on public.organization_members
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Rollen & Berechtigungen
-- ---------------------------------------------------------------------
create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module text not null,
  description_de text not null,
  description_en text not null
);

create table public.role_permissions (
  role public.org_role not null,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role, permission_key)
);

-- Individuelle Abweichungen pro Mitglied (v. a. für Rolle "staff").
create table public.member_permission_overrides (
  member_id uuid not null references public.organization_members (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  granted boolean not null,
  created_at timestamptz not null default now(),
  primary key (member_id, permission_key)
);
create index member_permission_overrides_org_idx on public.member_permission_overrides (organization_id);

-- ---------------------------------------------------------------------
-- Hilfsfunktionen (SECURITY DEFINER, festes search_path)
-- ---------------------------------------------------------------------
create or replace function private.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()));
$$;

create or replace function private.member_role(p_org uuid)
returns public.org_role language sql stable security definer set search_path = '' as $$
  select m.role from public.organization_members m
  join public.organizations o on o.id = m.organization_id and o.status = 'active'
  where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active';
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.member_role(p_org) is not null;
$$;

-- "Team" = alle Rollen außer client/prospect.
create or replace function private.is_org_staff(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_role(p_org) not in ('client', 'prospect'), false);
$$;

create or replace function private.has_org_role(p_org uuid, p_roles public.org_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_role(p_org) = any (p_roles), false);
$$;

create or replace function private.has_permission(p_org uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  with me as (
    select m.id, m.role from public.organization_members m
    join public.organizations o on o.id = m.organization_id and o.status = 'active'
    where m.organization_id = p_org and m.user_id = (select auth.uid()) and m.status = 'active'
  )
  select case
    when not exists (select 1 from me) then false
    when (select role from me) = 'owner' then true
    else coalesce(
      (select o.granted from public.member_permission_overrides o
        where o.member_id = (select id from me) and o.permission_key = p_permission),
      exists (select 1 from public.role_permissions rp
        where rp.role = (select role from me) and rp.permission_key = p_permission)
    )
  end;
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------
-- Audit-Log (append-only, keine sensiblen Inhalte speichern!)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 80),
  entity_type text not null check (char_length(entity_type) <= 60),
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

create or replace function private.write_audit(
  p_org uuid, p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_org, (select auth.uid()), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Einwilligungen (versioniert) & Datenschutzanfragen
-- ---------------------------------------------------------------------
create table public.consent_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade, -- null = Plattform
  kind text not null check (kind in ('terms', 'privacy', 'health_data', 'progress_photos', 'marketing_photos', 'ai_processing', 'vialwerk_link', 'custom')),
  version int not null check (version > 0),
  title text not null,
  body_md text not null,
  is_draft_legal boolean not null default true, -- rechtlich ungeprüft
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, kind, version)
);

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  consent_document_id uuid not null references public.consent_documents (id) on delete restrict,
  granted boolean not null,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  source text not null default 'web'
);
create index consent_records_user_idx on public.consent_records (user_id, consent_document_id);

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('access', 'export', 'rectification', 'erasure', 'restriction', 'objection')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'rejected')),
  note text check (char_length(note) <= 2000),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Systemeinstellungen & Feature Flags (nur Super-Admin schreibt)
-- ---------------------------------------------------------------------
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  description text not null default '',
  enabled boolean not null default false,
  rollout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Zweckgebundene, befristete Ausnahmezugriffe für Super-Admins.
create table public.admin_access_grants (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 500),
  approved_by uuid references auth.users (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at <= created_at + interval '72 hours')
);

-- ---------------------------------------------------------------------
-- Neue Benutzer: Profil automatisch anlegen
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'de' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Organisation anlegen (atomar: Org + Owner-Mitgliedschaft)
-- ---------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_slug text, p_focus text[] default '{}', p_timezone text default 'Europe/Berlin', p_locale text default 'de')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.organizations (name, slug, focus_areas, timezone, locale, created_by)
  values (p_name, lower(p_slug), coalesce(p_focus, '{}'), p_timezone, p_locale, (select auth.uid()))
  returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role) values (v_org, (select auth.uid()), 'owner');
  perform private.write_audit(v_org, 'organization.created', 'organization', v_org::text);
  return v_org;
end $$;
revoke all on function public.create_organization from public, anon;
grant execute on function public.create_organization to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.member_permission_overrides enable row level security;
alter table public.audit_logs enable row level security;
alter table public.consent_documents enable row level security;
alter table public.consent_records enable row level security;
alter table public.privacy_requests enable row level security;
alter table public.system_settings enable row level security;
alter table public.feature_flags enable row level security;
alter table public.admin_access_grants enable row level security;

-- Profile: eigenes Profil; Teammitglieder sehen Profile der Mitglieder ihrer Org.
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or exists (
    select 1 from public.organization_members target
    where target.user_id = profiles.id and target.status = 'active'
      and private.is_org_staff(target.organization_id)
  )
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Sperrfelder dürfen nur serverseitig (service_role) geändert werden:
create trigger profiles_protect before update on public.profiles
  for each row execute function private.protect_columns('id', 'account_locked_at', 'is_adult_confirmed');

create policy platform_admins_self on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy organizations_select on public.organizations for select to authenticated
  using (private.is_org_member(id));
create policy organizations_update on public.organizations for update to authenticated
  using (private.has_permission(id, 'organization.manage'))
  with check (private.has_permission(id, 'organization.manage'));
create trigger organizations_protect before update on public.organizations
  for each row execute function private.protect_columns('id', 'status', 'is_demo', 'created_by', 'slug');

create policy members_select on public.organization_members for select to authenticated using (
  user_id = (select auth.uid()) or private.is_org_staff(organization_id)
);
create policy members_insert on public.organization_members for insert to authenticated
  with check (private.has_permission(organization_id, 'team.manage') and role <> 'owner');
create policy members_update on public.organization_members for update to authenticated
  using (private.has_permission(organization_id, 'team.manage') and role <> 'owner')
  with check (private.has_permission(organization_id, 'team.manage') and role <> 'owner');
create policy members_delete on public.organization_members for delete to authenticated
  using (private.has_permission(organization_id, 'team.manage') and role <> 'owner');

create policy permissions_read on public.permissions for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);

create policy overrides_select on public.member_permission_overrides for select to authenticated
  using (private.is_org_staff(organization_id));
create policy overrides_write on public.member_permission_overrides for all to authenticated
  using (private.has_permission(organization_id, 'team.manage'))
  with check (
    private.has_permission(organization_id, 'team.manage')
    and exists (select 1 from public.organization_members m where m.id = member_id and m.organization_id = member_permission_overrides.organization_id)
  );

-- Audit: nur lesen, nur Owner bzw. berechtigte. Schreiben nur über private.write_audit.
create policy audit_select on public.audit_logs for select to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'audit.view'));

create policy consent_documents_read on public.consent_documents for select to authenticated
  using (organization_id is null or private.is_org_member(organization_id));
create policy consent_documents_write on public.consent_documents for all to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'organization.manage'))
  with check (organization_id is not null and private.has_permission(organization_id, 'organization.manage'));

create policy consent_records_own on public.consent_records for select to authenticated
  using (user_id = (select auth.uid()));
create policy consent_records_insert_own on public.consent_records for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy consent_records_withdraw_own on public.consent_records for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy privacy_requests_own on public.privacy_requests for select to authenticated
  using (user_id = (select auth.uid()) or (organization_id is not null and private.has_permission(organization_id, 'privacy.manage')));
create policy privacy_requests_insert_own on public.privacy_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'open');
create policy privacy_requests_update_org on public.privacy_requests for update to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'privacy.manage'))
  with check (organization_id is not null and private.has_permission(organization_id, 'privacy.manage'));

create policy feature_flags_read on public.feature_flags for select to authenticated using (true);
create policy feature_flags_admin on public.feature_flags for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());
create policy system_settings_admin on public.system_settings for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

create policy admin_grants_admin_read on public.admin_access_grants for select to authenticated
  using (private.is_super_admin() or private.has_org_role(organization_id, array['owner']::public.org_role[]));
-- Anlegen nur serverseitig (service_role) nach Freigabeprozess.
