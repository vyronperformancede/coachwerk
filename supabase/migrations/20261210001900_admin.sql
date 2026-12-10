-- Phase 26: Super-Admin-Bereich
-- Plattform-Kennzahlen (nur Zählwerte, keine Kundeninhalte), Organisations- und Benutzerverwaltung,
-- Sperren/Entsperren, Wartungsmodus, Ankündigungen, Fehlerprotokoll (ohne Inhalte), Systemstatus.
-- Super-Admin-Rechte gelten in der Datenbank nur mit abgeschlossener Zwei-Faktor-Anmeldung (aal2).

create or replace function private.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()))
     and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

-- Audit-Log: Plattform-Admins sehen alle Einträge (nur Metadaten, keine Inhalte)
create policy audit_select_admin on public.audit_logs for select to authenticated using (private.is_super_admin());

-- Datenschutzanfragen: Übersicht für Admins; Bearbeitung plattformbezogener Anfragen (ohne Organisation)
create policy privacy_requests_admin_read on public.privacy_requests for select to authenticated using (private.is_super_admin());
create policy privacy_requests_admin_update on public.privacy_requests for update to authenticated
  using (organization_id is null and private.is_super_admin()) with check (organization_id is null and private.is_super_admin());

-- ---------------------------------------------------------------------
-- Fehlerprotokoll: nur Routenmuster, Fehlertyp und Digest – keine Nachrichten, Parameter oder Nutzerdaten
-- ---------------------------------------------------------------------
create table public.error_events (
  id bigint generated always as identity primary key,
  route text not null check (char_length(route) <= 200),
  kind text not null check (char_length(kind) <= 60),
  digest text check (char_length(digest) <= 40),
  method text check (method in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS')),
  context text check (context in ('render', 'route', 'action', 'proxy', 'job')),
  created_at timestamptz not null default now()
);
create index error_events_created_idx on public.error_events (created_at desc);
alter table public.error_events enable row level security;
create policy error_events_admin on public.error_events for select to authenticated using (private.is_super_admin());
-- Schreiben nur über den Service-Role-Client (instrumentation.ts)

-- ---------------------------------------------------------------------
-- Öffentliche Systemhinweise (Wartungsmodus, Ankündigung) – lesbar für alle
-- ---------------------------------------------------------------------
insert into public.system_settings (key, value) values
  ('system.maintenance', '{"enabled": false, "message": ""}'::jsonb),
  ('system.announcement', '{"enabled": false, "message": "", "tone": "info"}'::jsonb),
  ('billing.promotion_codes', '{"enabled": false}'::jsonb)
on conflict (key) do nothing;

create or replace function public.system_notice()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'maintenance', coalesce((select value from public.system_settings where key = 'system.maintenance'), '{"enabled": false}'::jsonb),
    'announcement', coalesce((select value from public.system_settings where key = 'system.announcement'), '{"enabled": false}'::jsonb)
  );
$$;
grant execute on function public.system_notice() to anon, authenticated;

create or replace function private.validate_system_setting()
returns trigger language plpgsql as $$
begin
  if new.key = 'system.maintenance' and not (
    jsonb_typeof(new.value -> 'enabled') = 'boolean' and jsonb_typeof(new.value -> 'message') = 'string' and char_length(new.value ->> 'message') <= 500
  ) then raise exception 'invalid_setting' using errcode = '22023'; end if;
  if new.key = 'system.announcement' and not (
    jsonb_typeof(new.value -> 'enabled') = 'boolean' and jsonb_typeof(new.value -> 'message') = 'string' and char_length(new.value ->> 'message') <= 500
    and new.value ->> 'tone' in ('info', 'warning', 'success')
  ) then raise exception 'invalid_setting' using errcode = '22023'; end if;
  if new.key = 'billing.promotion_codes' and jsonb_typeof(new.value -> 'enabled') <> 'boolean' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger system_settings_validate before insert or update on public.system_settings
  for each row execute function private.validate_system_setting();

create or replace function private.audit_system_setting()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.write_audit(null, 'system_settings.' || lower(tg_op), 'system_setting', coalesce(new.key, old.key),
    jsonb_build_object('value', case when tg_op = 'DELETE' then null else new.value end));
  return null;
end $$;
create trigger system_settings_audit after insert or update or delete on public.system_settings
  for each row execute function private.audit_system_setting();
create or replace function private.audit_admin_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (case when tg_table_name = 'organization_entitlement_overrides' then (r ->> 'organization_id')::uuid end,
          auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, coalesce(r ->> 'key', r ->> 'organization_id'),
          case when tg_op = 'DELETE' then '{}'::jsonb else r - 'updated_at' end);
  return null;
end $$;
create trigger feature_flags_audit after insert or update or delete on public.feature_flags
  for each row execute function private.audit_admin_change();
create trigger entitlement_overrides_audit after insert or update or delete on public.organization_entitlement_overrides
  for each row execute function private.audit_admin_change();

-- ---------------------------------------------------------------------
-- Plattform-Kennzahlen
-- ---------------------------------------------------------------------
create or replace function public.admin_platform_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  with subs as (
    select s.status, s.interval, s.canceled_at, s.created_at, p.key as plan_key,
           (select pp.amount_cents from public.plan_prices pp where pp.plan_id = s.plan_id and pp.interval = coalesce(s.interval, 'month') and pp.is_active) as amount
    from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
    join public.organizations o on o.id = s.organization_id and not o.is_demo
  ),
  paid as (select * from subs where status = 'active' and amount is not null)
  select jsonb_build_object(
    'organizations', jsonb_build_object(
      'total', (select count(*) from public.organizations where not is_demo and status <> 'deleted'),
      'active', (select count(*) from public.organizations where not is_demo and status = 'active'),
      'suspended', (select count(*) from public.organizations where status = 'suspended'),
      'new30', (select count(*) from public.organizations where not is_demo and created_at > now() - interval '30 days')
    ),
    'users', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'new30', (select count(*) from auth.users where created_at > now() - interval '30 days'),
      'locked', (select count(*) from public.profiles where account_locked_at is not null)
    ),
    'activeCoaches', (select count(distinct m.user_id) from public.organization_members m join public.organizations o on o.id = m.organization_id and o.status = 'active' and not o.is_demo
                      where m.status = 'active' and m.role not in ('client', 'prospect')),
    'activeClients', (select count(*) from public.clients c join public.organizations o on o.id = c.organization_id and o.status = 'active' and not o.is_demo where c.status = 'active'),
    'subscriptions', jsonb_build_object(
      'active', (select count(*) from subs where status = 'active'),
      'trialing', (select count(*) from subs where status = 'trialing'),
      'pastDue', (select count(*) from subs where status in ('past_due', 'unpaid')),
      'canceled30', (select count(*) from subs where canceled_at > now() - interval '30 days'),
      'byPlan', (select coalesce(jsonb_object_agg(plan_key, n), '{}'::jsonb) from (select plan_key, count(*) n from subs where status in ('active', 'trialing') group by plan_key) q),
      'unpriced', (select count(*) from subs where status = 'active' and amount is null)
    ),
    'mrrCents', (select coalesce(sum(case when interval = 'year' then round(amount / 12.0) else amount end), 0) from paid),
    'arrCents', (select coalesce(sum(case when interval = 'year' then amount else amount * 12 end), 0) from paid),
    'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files),
    'errors24h', (select count(*) from public.error_events where created_at > now() - interval '24 hours'),
    'openPrivacyRequests', (select count(*) from public.privacy_requests where status in ('open', 'in_progress'))
  ) into r;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- Organisationen
-- ---------------------------------------------------------------------
create or replace function public.admin_list_organizations(p_query text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (x->>'createdAt') desc), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'id', o.id, 'name', o.name, 'slug', o.slug, 'status', o.status, 'isDemo', o.is_demo, 'createdAt', o.created_at,
      'plan', (select p.key from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.organization_id = o.id),
      'subscriptionStatus', (select s.status from public.subscriptions s where s.organization_id = o.id),
      'trialEnd', (select s.trial_end from public.subscriptions s where s.organization_id = o.id),
      'activeClients', (select count(*) from public.clients c where c.organization_id = o.id and c.status = 'active'),
      'staff', (select count(*) from public.organization_members m where m.organization_id = o.id and m.status = 'active' and m.role not in ('client', 'prospect')),
      'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files f where f.organization_id = o.id),
      'owner', (select jsonb_build_object('name', pr.full_name, 'email', u.email) from public.organization_members m
                join auth.users u on u.id = m.user_id left join public.profiles pr on pr.id = m.user_id
                where m.organization_id = o.id and m.role = 'owner' limit 1),
      'overrides', (select to_jsonb(ov) - 'organization_id' from public.organization_entitlement_overrides ov where ov.organization_id = o.id)
    ) x
    from public.organizations o
    where o.status <> 'deleted' and (p_query is null or p_query = '' or o.name ilike '%' || p_query || '%' or o.slug::text ilike '%' || p_query || '%')
    order by o.created_at desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
  ) q;
  return r;
end $$;

create or replace function public.admin_set_organization_status(p_org uuid, p_status public.org_status, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason) > 500 then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.organizations set status = p_status where id = p_org;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.write_audit(p_org, 'organization.' || p_status::text, 'organization', p_org::text, jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------------
-- Benutzer
-- ---------------------------------------------------------------------
create or replace function public.admin_list_users(p_query text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (x->>'createdAt') desc), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'id', u.id, 'email', u.email, 'name', p.full_name, 'createdAt', u.created_at, 'lastSignInAt', u.last_sign_in_at,
      'emailConfirmed', u.email_confirmed_at is not null, 'lockedAt', p.account_locked_at,
      'isAdmin', exists (select 1 from public.platform_admins a where a.user_id = u.id),
      'memberships', (select coalesce(jsonb_agg(jsonb_build_object('org', o.name, 'role', m.role)), '[]'::jsonb)
                      from public.organization_members m join public.organizations o on o.id = m.organization_id where m.user_id = u.id)
    ) x
    from auth.users u left join public.profiles p on p.id = u.id
    where p_query is null or p_query = '' or u.email ilike '%' || p_query || '%' or p.full_name ilike '%' || p_query || '%'
    order by u.created_at desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
  ) q;
  return r;
end $$;

-- Sperren/Entsperren: Profilmarke + Audit. Die Anmeldesperre in Supabase Auth setzt die Server-Action zusätzlich (Service-Role).
create or replace function public.admin_set_user_lock(p_user uuid, p_locked boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = (select auth.uid()) then raise exception 'cannot_lock_self' using errcode = '22023'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason) > 500 then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.profiles set account_locked_at = case when p_locked then now() end where id = p_user;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.write_audit(null, case when p_locked then 'user.locked' else 'user.unlocked' end, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- Eigene Sperre prüfen (für die App: gesperrte Konten werden abgemeldet)
create or replace function public.my_account_locked()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select account_locked_at is not null from public.profiles where id = (select auth.uid())), false);
$$;

-- Systemstatus (Warteschlangen, Fehler, letzte Joblaufzeit)
create or replace function public.admin_system_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'dbTime', now(),
    'lastJobRun', (select value from public.system_settings where key = 'jobs.last_run'),
    'automationQueue', jsonb_build_object(
      'pending', (select count(*) from public.automation_runs where status = 'pending'),
      'failed24h', (select count(*) from public.automation_runs where status = 'failed' and coalesce(finished_at, created_at) > now() - interval '24 hours')
    ),
    'emailOutbox', jsonb_build_object(
      'pending', (select count(*) from public.email_outbox where status = 'pending'),
      'failed7d', (select count(*) from public.email_outbox where status = 'failed' and created_at > now() - interval '7 days')
    ),
    'stripeEvents24h', (select count(*) from public.stripe_events where received_at > now() - interval '24 hours'),
    'errors24h', (select count(*) from public.error_events where created_at > now() - interval '24 hours'),
    'migrations', (select count(*) from supabase_migrations.schema_migrations)
  );
end $$;

revoke all on function public.admin_platform_stats() from public, anon;
revoke all on function public.admin_list_organizations(text, int, int) from public, anon;
revoke all on function public.admin_set_organization_status(uuid, public.org_status, text) from public, anon;
revoke all on function public.admin_list_users(text, int, int) from public, anon;
revoke all on function public.admin_set_user_lock(uuid, boolean, text) from public, anon;
revoke all on function public.admin_system_status() from public, anon;
grant execute on function public.admin_platform_stats(), public.admin_list_organizations(text, int, int), public.admin_set_organization_status(uuid, public.org_status, text),
  public.admin_list_users(text, int, int), public.admin_set_user_lock(uuid, boolean, text), public.admin_system_status(), public.my_account_locked() to authenticated;

grant execute on all functions in schema private to authenticated;
