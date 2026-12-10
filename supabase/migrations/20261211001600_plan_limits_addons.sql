-- Paket 8b (§33): weitere Tariflimits (Videospeicher, KI-Anfragen, API-Anfragen), Zusatzpakete (Add-ons)
-- und Preisvarianten (Einführungs-/Bestandskundenpreise). Alle Beträge sind optional und werden ausschließlich
-- vom Super-Admin gepflegt – die Migration legt KEINE Preise an.

-- ---------------------------------------------------------------------
-- Neue Limits (NULL = unbegrenzt)
-- ---------------------------------------------------------------------
alter table public.subscription_plans
  add column video_storage_mb int check (video_storage_mb >= 0),
  add column ai_requests_month int check (ai_requests_month >= 0),
  add column api_requests_day int check (api_requests_day >= 0);
alter table public.organization_entitlement_overrides
  add column video_storage_mb int check (video_storage_mb >= 0),
  add column ai_requests_month int check (ai_requests_month >= 0),
  add column api_requests_day int check (api_requests_day >= 0);

-- ---------------------------------------------------------------------
-- Zusatzpakete: Katalog + Zuweisung je Organisation (durch Super-Admin)
-- ---------------------------------------------------------------------
create table public.plan_addons (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  extra_active_clients int not null default 0 check (extra_active_clients between 0 and 100000),
  extra_staff int not null default 0 check (extra_staff between 0 and 10000),
  extra_storage_mb int not null default 0 check (extra_storage_mb between 0 and 10000000),
  extra_video_storage_mb int not null default 0 check (extra_video_storage_mb between 0 and 10000000),
  extra_ai_requests_month int not null default 0 check (extra_ai_requests_month between 0 and 10000000),
  extra_api_requests_day int not null default 0 check (extra_api_requests_day between 0 and 10000000),
  features text[] not null default '{}',
  -- Optionaler interner Richtwert; NULL = kein freigegebener Preis
  amount_cents int check (amount_cents >= 0),
  interval text not null default 'month' check (interval in ('month', 'year', 'once')),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_addons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  addon_id uuid not null references public.plan_addons (id) on delete restrict,
  quantity int not null default 1 check (quantity between 1 and 100),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  note text check (char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index organization_addons_org_idx on public.organization_addons (organization_id);

-- ---------------------------------------------------------------------
-- Preisvarianten: Einführungspreis (zeitlich begrenzt, nur Erstabschluss) und Bestandskundenpreis (Zuweisung)
-- ---------------------------------------------------------------------
create table public.plan_price_variants (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  interval public.plan_interval not null,
  kind text not null check (kind in ('intro', 'legacy')),
  label text not null check (char_length(label) between 1 and 80),
  amount_cents int check (amount_cents >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  stripe_price_id text unique check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default false,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  -- Aktiv nur mit Betrag UND Stripe-Preis (keine halb konfigurierten Preise)
  check (not is_active or (amount_cents is not null and stripe_price_id is not null))
);

create table public.organization_price_assignments (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  variant_id uuid not null references public.plan_price_variants (id) on delete cascade,
  note text check (char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function private.price_variant_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.stripe_price_id is not null and exists (select 1 from public.plan_prices p where p.stripe_price_id = new.stripe_price_id) then
    raise exception 'stripe_price_in_use' using errcode = '23505';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger plan_price_variants_guard before insert or update on public.plan_price_variants for each row execute function private.price_variant_guard();

create or replace function private.price_assignment_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select kind from public.plan_price_variants where id = new.variant_id) is distinct from 'legacy' then
    raise exception 'variant_not_legacy' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger organization_price_assignments_guard before insert or update on public.organization_price_assignments for each row execute function private.price_assignment_guard();

create trigger plan_addons_touch before update on public.plan_addons for each row execute function private.touch_updated_at();

-- Protokoll (ohne Betragsänderungen zu verschweigen)
create or replace function private.audit_plan_extras()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (case when tg_table_name in ('organization_addons', 'organization_price_assignments') then (r ->> 'organization_id')::uuid end,
    auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'organization_id'),
    r - 'description' - 'note' - 'created_at' - 'updated_at');
  return coalesce(new, old);
end $$;
create trigger plan_addons_audit after insert or update or delete on public.plan_addons for each row execute function private.audit_plan_extras();
create trigger organization_addons_audit after insert or update or delete on public.organization_addons for each row execute function private.audit_plan_extras();
create trigger plan_price_variants_audit after insert or update or delete on public.plan_price_variants for each row execute function private.audit_plan_extras();
create trigger organization_price_assignments_audit after insert or update or delete on public.organization_price_assignments for each row execute function private.audit_plan_extras();

-- ---------------------------------------------------------------------
-- KI-Kontingent (Zählung ohne Inhalte; nur Funktion + Zeitpunkt)
-- ---------------------------------------------------------------------
create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  feature text not null check (feature ~ '^[a-z_]{2,40}$'),
  created_at timestamptz not null default now()
);
create index ai_usage_events_org_idx on public.ai_usage_events (organization_id, created_at desc);

-- ---------------------------------------------------------------------
-- Berechtigungen
-- ---------------------------------------------------------------------
alter table public.plan_addons enable row level security;
alter table public.organization_addons enable row level security;
alter table public.plan_price_variants enable row level security;
alter table public.organization_price_assignments enable row level security;
alter table public.ai_usage_events enable row level security;

create policy plan_addons_admin on public.plan_addons for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
-- Organisationen sehen nur die ihnen zugewiesenen Pakete
create policy plan_addons_assigned on public.plan_addons for select to authenticated using (
  exists (select 1 from public.organization_addons oa where oa.addon_id = plan_addons.id and private.has_permission(oa.organization_id, 'billing.manage'))
);
create policy organization_addons_admin on public.organization_addons for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
create policy organization_addons_read on public.organization_addons for select to authenticated using (private.has_permission(organization_id, 'billing.manage'));
create policy plan_price_variants_admin on public.plan_price_variants for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
create policy organization_price_assignments_admin on public.organization_price_assignments for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
create policy ai_usage_events_read on public.ai_usage_events for select to authenticated using (private.has_permission(organization_id, 'organization.manage') or private.is_super_admin());
-- Schreiben in ai_usage_events nur über ai_consume_quota (service_role)

-- ---------------------------------------------------------------------
-- Berechnung der Ansprüche inkl. Zusatzpaketen
-- ---------------------------------------------------------------------
create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.subscriptions; p public.subscription_plans; o public.organization_entitlement_overrides; v_active boolean; v_grace int;
  a record; v_clients int; v_staff int; v_storage int; v_video int; v_ai int; v_api int;
begin
  select * into s from public.subscriptions where organization_id = p_org;
  if s.id is null then
    return jsonb_build_object('active', false, 'status', 'none', 'features', '[]'::jsonb, 'maxActiveClients', 0, 'maxStaff', 1, 'storageMb', 0,
      'videoStorageMb', 0, 'aiRequestsMonth', 0, 'apiRequestsDay', 0);
  end if;
  select * into p from public.subscription_plans where id = s.plan_id;
  select * into o from public.organization_entitlement_overrides where organization_id = p_org;
  select coalesce((value #>> '{}')::int, 7) into v_grace from public.system_settings where key = 'billing.grace_days';
  v_active := case
    when s.status = 'trialing' then s.trial_end is null or s.trial_end > now()
    when s.status = 'active' then true
    -- Kulanzzeit bei fehlgeschlagener Zahlung
    when s.status = 'past_due' then coalesce(s.current_period_end, now()) + make_interval(days => coalesce(v_grace, 7)) > now()
    else false
  end;
  -- Aktive Zusatzpakete (Mengen werden multipliziert)
  select coalesce(sum(x.extra_active_clients * oa.quantity), 0)::int as clients, coalesce(sum(x.extra_staff * oa.quantity), 0)::int as staff,
         coalesce(sum(x.extra_storage_mb::bigint * oa.quantity), 0)::bigint as storage, coalesce(sum(x.extra_video_storage_mb::bigint * oa.quantity), 0)::bigint as video,
         coalesce(sum(x.extra_ai_requests_month::bigint * oa.quantity), 0)::bigint as ai, coalesce(sum(x.extra_api_requests_day::bigint * oa.quantity), 0)::bigint as api,
         coalesce(array_agg(distinct f) filter (where f is not null), '{}') as features
  into a
  from public.organization_addons oa
  join public.plan_addons x on x.id = oa.addon_id and x.archived_at is null
  left join lateral unnest(x.features) f on true
  where oa.organization_id = p_org and oa.starts_at <= now() and (oa.ends_at is null or oa.ends_at > now());
  -- Basis (Override vor Tarif); NULL = unbegrenzt, Zusatzpakete erhöhen nur begrenzte Werte
  v_clients := coalesce(o.max_active_clients, p.max_active_clients);
  v_staff := coalesce(o.max_staff, p.max_staff);
  v_storage := coalesce(o.storage_mb, p.storage_mb);
  v_video := coalesce(o.video_storage_mb, p.video_storage_mb);
  v_ai := coalesce(o.ai_requests_month, p.ai_requests_month);
  v_api := coalesce(o.api_requests_day, p.api_requests_day);
  return jsonb_build_object(
    'active', v_active,
    'status', case when s.status = 'trialing' and not v_active then 'expired' else s.status::text end,
    'plan', p.key, 'planName', p.name, 'trialEnd', s.trial_end, 'currentPeriodEnd', s.current_period_end,
    'cancelAtPeriodEnd', s.cancel_at_period_end, 'interval', s.interval, 'hasStripe', s.stripe_subscription_id is not null,
    'features', case when v_active then to_jsonb(array(
      select distinct f from unnest(p.features || coalesce(o.extra_features, '{}') || a.features) f
      -- Sensible Module zusätzlich hinter globalem Schalter (Super-Admin, nach rechtlicher Prüfung)
      where f not in ('lab_values', 'cycle_tracking')
         or exists (select 1 from public.feature_flags ff where ff.key = 'module.' || f and ff.enabled))) else '[]'::jsonb end,
    'maxActiveClients', case when v_active then v_clients + a.clients else 0 end,
    'unlimitedClients', v_active and v_clients is null,
    'maxStaff', case when v_active then v_staff + a.staff else 1 end,
    'unlimitedStaff', v_active and v_staff is null,
    'storageMb', case when v_active then least(v_storage + a.storage, 2147483647) else 0 end,
    'unlimitedStorage', v_active and v_storage is null,
    'videoStorageMb', case when v_active then least(v_video + a.video, 2147483647) else 0 end,
    'unlimitedVideoStorage', v_active and v_video is null,
    'aiRequestsMonth', case when v_active then least(v_ai + a.ai, 2147483647) else 0 end,
    'unlimitedAiRequests', v_active and v_ai is null,
    'apiRequestsDay', case when v_active then least(v_api + a.api, 2147483647) else 0 end,
    'unlimitedApiRequests', v_active and v_api is null
  );
end $$;

create or replace function public.my_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.org_entitlements(p_org) || jsonb_build_object('usage', jsonb_build_object(
    'activeClients', (select count(*) from public.clients where organization_id = p_org and status in ('invited', 'onboarding', 'active')),
    'staff', (select count(*) from public.organization_members where organization_id = p_org and status = 'active' and role not in ('client', 'prospect')),
    'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files where organization_id = p_org),
    'videoStorageBytes', (select coalesce(sum(size_bytes), 0) from public.files where organization_id = p_org and purpose::text in ('video_analysis', 'screen_recording')),
    'aiRequestsMonth', (select count(*) from public.ai_usage_events where organization_id = p_org and created_at >= date_trunc('month', now())),
    'apiRequestsToday', (select count(*) from public.api_request_logs where organization_id = p_org and created_at >= date_trunc('day', now()))
  ));
end $$;

-- Speicher- und Videospeicherlimit beim Anlegen von Dateien
create or replace function private.enforce_storage_limit()
returns trigger language plpgsql as $$
declare e jsonb; used bigint;
begin
  -- auth.role() statt current_user: Limits gelten auch in RPCs, die ein Nutzer aufruft (z. B. Einladung annehmen, Lead umwandeln)
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if new.purpose::text in ('video_analysis', 'screen_recording') and not coalesce((e ->> 'unlimitedVideoStorage')::boolean, false) then
    select coalesce(sum(size_bytes), 0) into used from public.files
    where organization_id = new.organization_id and purpose::text in ('video_analysis', 'screen_recording');
    if used + new.size_bytes > coalesce((e ->> 'videoStorageMb')::bigint, 0) * 1024 * 1024 then
      raise exception 'plan_limit_video' using errcode = '54000';
    end if;
  end if;
  if (e ->> 'unlimitedStorage')::boolean then return new; end if;
  select coalesce(sum(size_bytes), 0) into used from public.files where organization_id = new.organization_id;
  if used + new.size_bytes > coalesce((e ->> 'storageMb')::bigint, 0) * 1024 * 1024 then
    raise exception 'plan_limit_storage' using errcode = '54000';
  end if;
  return new;
end $$;

-- API: zusätzlich Tageskontingent je Organisation (Protokoll zählt alle Anfragen des Tages, UTC)
create or replace function public.api_authenticate(p_hash text)
returns table (key_id uuid, organization_id uuid, mode text, scopes text[], rate_limit int, hits int, allowed boolean, reason text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare k public.api_keys; v_hits int; v_window timestamptz := date_trunc('minute', now()); e jsonb; v_today int;
begin
  select * into k from public.api_keys a where a.key_hash = p_hash;
  if k.id is null then return query select null::uuid, null::uuid, null::text, null::text[], 0, 0, false, 'invalid'; return; end if;
  if k.revoked_at is not null or (k.expires_at is not null and k.expires_at <= now()) then
    return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, 0, false, 'invalid'; return;
  end if;
  if not exists (select 1 from public.organizations o where o.id = k.organization_id and o.status = 'active')
     or not private.org_has_feature(k.organization_id, 'integrations') then
    return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, 0, false, 'plan'; return;
  end if;
  e := private.org_entitlements(k.organization_id);
  if not coalesce((e ->> 'unlimitedApiRequests')::boolean, false) then
    select count(*) into v_today from public.api_request_logs l where l.organization_id = k.organization_id and l.created_at >= date_trunc('day', now());
    if v_today >= coalesce((e ->> 'apiRequestsDay')::int, 0) then
      return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, 0, false, 'daily_limit'; return;
    end if;
  end if;
  insert into public.api_rate_buckets as b (key_id, window_start, hits) values (k.id, v_window, 1)
  on conflict on constraint api_rate_buckets_pkey do update set hits = b.hits + 1
  returning b.hits into v_hits;
  if k.last_used_at is null or k.last_used_at < now() - interval '1 minute' then
    update public.api_keys set last_used_at = now() where id = k.id;
  end if;
  return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, v_hits, v_hits <= k.rate_limit_per_min,
    case when v_hits <= k.rate_limit_per_min then null else 'rate_limited' end;
end $$;
revoke execute on function public.api_authenticate(text) from public, anon, authenticated;
grant execute on function public.api_authenticate(text) to service_role;

-- KI-Kontingent verbrauchen (für den späteren, freigegebenen KI-Anbieter; nur Systemprozesse)
create or replace function public.ai_consume_quota(p_org uuid, p_feature text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e jsonb; n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai_quota:' || p_org::text, 0));
  e := private.org_entitlements(p_org);
  if not coalesce((e ->> 'active')::boolean, false) then return false; end if;
  if not coalesce((e ->> 'unlimitedAiRequests')::boolean, false) then
    select count(*) into n from public.ai_usage_events where organization_id = p_org and created_at >= date_trunc('month', now());
    if n >= coalesce((e ->> 'aiRequestsMonth')::int, 0) then return false; end if;
  end if;
  insert into public.ai_usage_events (organization_id, feature) values (p_org, p_feature);
  return true;
end $$;
revoke execute on function public.ai_consume_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_consume_quota(uuid, text) to service_role;

-- Preis für den Checkout der eigenen Organisation: Bestandspreis (Zuweisung) > Einführungspreis (nur Erstabschluss) > Standard
create or replace function public.checkout_price(p_org uuid, p_plan text, p_interval public.plan_interval)
returns table (stripe_price_id text, amount_cents int, currency text, variant text, label text, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_plan uuid;
begin
  if not private.has_permission(p_org, 'billing.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_plan from public.subscription_plans where key = p_plan and archived_at is null and not contact_sales;
  if v_plan is null then return; end if;
  return query
    select v.stripe_price_id, v.amount_cents, v.currency, v.kind, v.label, v.ends_at
    from public.organization_price_assignments pa join public.plan_price_variants v on v.id = pa.variant_id
    where pa.organization_id = p_org and v.plan_id = v_plan and v.interval = p_interval and v.is_active
      and (v.ends_at is null or v.ends_at > now());
  if found then return; end if;
  if not exists (select 1 from public.subscriptions s where s.organization_id = p_org and s.stripe_subscription_id is not null) then
    return query
      select v.stripe_price_id, v.amount_cents, v.currency, v.kind, v.label, v.ends_at
      from public.plan_price_variants v
      where v.plan_id = v_plan and v.interval = p_interval and v.kind = 'intro' and v.is_active
        and (v.starts_at is null or v.starts_at <= now()) and (v.ends_at is null or v.ends_at > now())
      order by v.amount_cents limit 1;
    if found then return; end if;
  end if;
  return query
    select pp.stripe_price_id, pp.amount_cents, pp.currency, 'standard'::text, null::text, null::timestamptz
    from public.plan_prices pp
    where pp.plan_id = v_plan and pp.interval = p_interval and pp.is_active and pp.stripe_price_id is not null and pp.amount_cents is not null;
end $$;
revoke execute on function public.checkout_price(uuid, text, public.plan_interval) from public, anon;
grant execute on function public.checkout_price(uuid, text, public.plan_interval) to authenticated;

grant execute on all functions in schema private to authenticated;
