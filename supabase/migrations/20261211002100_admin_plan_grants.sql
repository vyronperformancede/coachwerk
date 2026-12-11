-- Super-Admin: Tarif einer Organisation ohne Stripe vergeben (befristet oder unbefristet) und Testphase verlängern.
-- Nur mit Begründung, protokolliert im Audit-Log. Gesperrt, solange ein laufendes Stripe-Abo besteht
-- (das wird ausschließlich über Stripe geändert). Ein späteres Stripe-Abo ersetzt die manuelle Vergabe (Webhook).

alter table public.subscriptions
  add column manual_grant boolean not null default false,
  add column manual_until timestamptz,
  add column manual_note text check (char_length(manual_note) <= 500);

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
    -- Manuell vergebener Tarif (Super-Admin, ohne Stripe) gilt bis manual_until (NULL = unbefristet)
    when s.status = 'active' then not s.manual_grant or s.manual_until is null or s.manual_until > now()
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
    'status', case when s.status in ('trialing', 'active') and not v_active then 'expired' else s.status::text end,
    'manualGrant', s.manual_grant, 'manualUntil', s.manual_until,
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

create or replace function public.admin_platform_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  with subs as (
    select s.status, s.interval, s.canceled_at, s.created_at, p.key as plan_key, s.manual_grant,
           (select pp.amount_cents from public.plan_prices pp where pp.plan_id = s.plan_id and pp.interval = coalesce(s.interval, 'month') and pp.is_active) as amount
    from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
    join public.organizations o on o.id = s.organization_id and not o.is_demo
  ),
  -- Manuell vergebene Tarife sind kein Umsatz
  paid as (select * from subs where status = 'active' and amount is not null and not manual_grant)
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
      'active', (select count(*) from subs where status = 'active' and not manual_grant),
      'manual', (select count(*) from subs where status = 'active' and manual_grant),
      'trialing', (select count(*) from subs where status = 'trialing'),
      'pastDue', (select count(*) from subs where status in ('past_due', 'unpaid')),
      'canceled30', (select count(*) from subs where canceled_at > now() - interval '30 days'),
      'byPlan', (select coalesce(jsonb_object_agg(plan_key, n), '{}'::jsonb) from (select plan_key, count(*) n from subs where status in ('active', 'trialing') group by plan_key) q),
      'unpriced', (select count(*) from subs where status = 'active' and amount is null and not manual_grant)
    ),
    'mrrCents', (select coalesce(sum(case when interval = 'year' then round(amount / 12.0) else amount end), 0) from paid),
    'arrCents', (select coalesce(sum(case when interval = 'year' then amount else amount * 12 end), 0) from paid),
    'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files),
    'errors24h', (select count(*) from public.error_events where created_at > now() - interval '24 hours'),
    'openPrivacyRequests', (select count(*) from public.privacy_requests where status in ('open', 'in_progress'))
  ) into r;
  return r;
end $$;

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
      'manualGrant', (select s.manual_grant from public.subscriptions s where s.organization_id = o.id),
      'manualUntil', (select s.manual_until from public.subscriptions s where s.organization_id = o.id),
      'liveStripe', (select s.stripe_subscription_id is not null and s.status not in ('canceled', 'incomplete_expired') and not s.manual_grant
                     from public.subscriptions s where s.organization_id = o.id),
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

create or replace function private.admin_billing_guard(p_org uuid, p_reason text)
returns public.subscriptions language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 5 or char_length(p_reason) > 500 then raise exception 'reason_required' using errcode = '22023'; end if;
  if not exists (select 1 from public.organizations where id = p_org and status <> 'deleted') then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into s from public.subscriptions where organization_id = p_org for update;
  if s.id is not null and s.stripe_subscription_id is not null and not s.manual_grant and s.status not in ('canceled', 'incomplete_expired') then
    raise exception 'stripe_subscription_active' using errcode = '55000';
  end if;
  return s;
end $$;

-- Tarif vergeben: p_until = letzter gültiger Tag (Europe/Berlin), NULL = unbefristet
create or replace function public.admin_grant_plan(p_org uuid, p_plan text, p_until date, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions; v_plan uuid; v_until timestamptz;
begin
  s := private.admin_billing_guard(p_org, p_reason);
  select id into v_plan from public.subscription_plans where key = p_plan and archived_at is null;
  if v_plan is null then raise exception 'invalid_plan' using errcode = '22023'; end if;
  v_until := case when p_until is null then null else ((p_until + 1)::timestamp at time zone 'Europe/Berlin') end;
  if v_until is not null and v_until <= now() then raise exception 'invalid_date' using errcode = '22023'; end if;
  insert into public.subscriptions (organization_id, plan_id, status, interval, manual_grant, manual_until, manual_note, trial_end, current_period_end,
                                    cancel_at_period_end, canceled_at, stripe_event_created)
  values (p_org, v_plan, 'active', null, true, v_until, btrim(p_reason), null, v_until, false, null, now())
  on conflict (organization_id) do update set
    plan_id = excluded.plan_id, status = 'active', interval = null, manual_grant = true, manual_until = excluded.manual_until,
    manual_note = excluded.manual_note, trial_end = null, current_period_end = excluded.current_period_end, cancel_at_period_end = false,
    canceled_at = null,
    -- ältere Stripe-Ereignisse eines beendeten Abos überschreiben die Vergabe nicht mehr
    stripe_event_created = now();
  perform private.write_audit(p_org, 'billing.plan_granted', 'subscription', p_org::text,
    jsonb_build_object('reason', btrim(p_reason), 'plan', p_plan, 'until', p_until, 'previousPlan', s.plan_id, 'previousStatus', s.status));
end $$;

-- Testphase verlängern (auch eine bereits abgelaufene); nicht bei manueller Vergabe oder laufendem Stripe-Abo
create or replace function public.admin_extend_trial(p_org uuid, p_days int, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  s := private.admin_billing_guard(p_org, p_reason);
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if s.id is null or s.status <> 'trialing' then raise exception 'not_trialing' using errcode = '55000'; end if;
  update public.subscriptions set trial_end = greatest(coalesce(trial_end, now()), now()) + make_interval(days => p_days), stripe_event_created = now()
  where id = s.id;
  perform private.write_audit(p_org, 'billing.trial_extended', 'subscription', p_org::text,
    jsonb_build_object('reason', btrim(p_reason), 'days', p_days, 'previousTrialEnd', s.trial_end));
end $$;

-- Manuelle Vergabe sofort beenden (Daten bleiben erhalten; Organisation ist danach ohne aktiven Tarif)
create or replace function public.admin_end_grant(p_org uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  s := private.admin_billing_guard(p_org, p_reason);
  if s.id is null or not s.manual_grant then raise exception 'no_grant' using errcode = '55000'; end if;
  update public.subscriptions set status = 'canceled', canceled_at = now(), manual_until = least(coalesce(manual_until, now()), now()), stripe_event_created = now()
  where id = s.id;
  perform private.write_audit(p_org, 'billing.plan_grant_ended', 'subscription', p_org::text, jsonb_build_object('reason', btrim(p_reason)));
end $$;

revoke all on function public.admin_grant_plan(uuid, text, date, text), public.admin_extend_trial(uuid, int, text), public.admin_end_grant(uuid, text) from public, anon;
grant execute on function public.admin_grant_plan(uuid, text, date, text), public.admin_extend_trial(uuid, int, text), public.admin_end_grant(uuid, text) to authenticated;
revoke all on function private.admin_billing_guard(uuid, text) from public, anon;
grant execute on all functions in schema private to authenticated;
