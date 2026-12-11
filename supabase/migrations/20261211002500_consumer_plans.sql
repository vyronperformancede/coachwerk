-- Coach-Marktplatz, Stufe 2: Nutzer-Tarife für Selbst-Tracker (Konzept vom 11.12.2026).
-- * subscription_plans.audience trennt Coach-Tarife ('coach') von Nutzer-Tarifen ('consumer').
-- * Drei Nutzer-Tarife Basic, Plus, Premium – OHNE Preise (Beträge erst nach Freigabe des Betreibers in /admin/tarife).
-- * Neue persönliche Bereiche starten mit 7 Tagen Test im Umfang von Basic (eingeschränkt, ohne Karte).
-- * Nach Ablauf ohne Abo: Daten bleiben les- und exportierbar, neue Einträge werden in der Datenbank gesperrt.
-- * Funktionsschlüssel: self_tracking (Grundfunktionen), nutrition, progress_photos, reports, coach_finder.

alter table public.subscription_plans add column audience text not null default 'coach' check (audience in ('coach', 'consumer'));

insert into public.subscription_plans (key, name, description, max_active_clients, max_staff, storage_mb, video_storage_mb, ai_requests_month, api_requests_day, features, sort, is_public, contact_sales, audience)
values
  ('consumer_basic', 'Basic', 'Training mit Rekorden und Muskelbildern, Messwerte und Fortschrittsdiagramme, Gewohnheiten und Cardio.',
   1, 1, 200, 0, 0, 0, array['self_tracking'], 110, true, false, 'consumer'),
  ('consumer_plus', 'Plus', 'Alles aus Basic, dazu Ernährung komplett (Barcode, Rezepte, Mahlzeiten), Fortschrittsfotos mit Vergleich und Berichte.',
   1, 1, 2048, 0, 0, 0, array['self_tracking', 'nutrition', 'progress_photos', 'reports'], 120, true, false, 'consumer'),
  ('consumer_premium', 'Premium', 'Alles aus Plus, dazu „Coach finden“ und Coach-Anfragen.',
   1, 1, 2048, 0, 0, 0, array['self_tracking', 'nutrition', 'progress_photos', 'reports', 'coach_finder'], 130, true, false, 'consumer')
on conflict (key) do nothing;

-- Preiszeilen ohne Betrag (Checkout bleibt gesperrt, bis Beträge freigegeben und mit Stripe abgeglichen sind)
insert into public.plan_prices (plan_id, interval, amount_cents, currency, stripe_price_id, is_active)
select p.id, iv.iv, null, 'EUR', null, true
from public.subscription_plans p
cross join (values ('month'::public.plan_interval), ('year'::public.plan_interval)) as iv(iv)
where p.audience = 'consumer'
on conflict (plan_id, interval) do nothing;

insert into public.system_settings (key, value) values ('billing.consumer_trial', '{"days": 7, "plan": "consumer_basic"}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Testphase: Coach-Organisationen wie bisher, persönliche Bereiche mit Nutzer-Test
-- ---------------------------------------------------------------------
create or replace function private.start_trial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cfg jsonb; v_plan uuid;
begin
  if new.kind = 'personal' then
    select value into v_cfg from public.system_settings where key = 'billing.consumer_trial';
    select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'consumer_basic') and audience = 'consumer';
  else
    select value into v_cfg from public.system_settings where key = 'billing.trial';
    select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'business') and audience = 'coach';
  end if;
  if v_plan is null then return new; end if;
  insert into public.subscriptions (organization_id, plan_id, status, trial_end)
  values (new.id, v_plan, 'trialing', now() + make_interval(days => coalesce((v_cfg ->> 'days')::int, 7)))
  on conflict (organization_id) do nothing;
  return new;
end $$;

-- Bestehende persönliche Bereiche ohne Abo bekommen den Test nachträglich
insert into public.subscriptions (organization_id, plan_id, status, trial_end)
select o.id, p.id, 'trialing', now() + interval '7 days'
from public.organizations o
join public.subscription_plans p on p.key = 'consumer_basic'
where o.kind = 'personal' and not exists (select 1 from public.subscriptions s where s.organization_id = o.id);

-- Vorläufige Rechte aus Stufe 1 entfallen: persönliche Bereiche ohne Abo haben keine Funktionen
create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return private.org_entitlements_plan(p_org)
    || jsonb_build_object('personal', exists (select 1 from public.organizations where id = p_org and kind = 'personal'));
end $$;

-- Tarif-Gruppen dürfen nicht über Kreuz gebucht werden
create or replace function private.subscription_audience_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_kind text; v_aud text;
begin
  select kind into v_kind from public.organizations where id = new.organization_id;
  select audience into v_aud from public.subscription_plans where id = new.plan_id;
  if (v_kind = 'personal') <> (v_aud = 'consumer') then
    raise exception 'plan_audience_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger subscriptions_audience_guard before insert or update of plan_id on public.subscriptions
  for each row execute function private.subscription_audience_guard();

-- ---------------------------------------------------------------------
-- Schreibsperre im persönlichen Bereich (ohne aktives Abo bzw. ohne Tariffunktion)
-- Argument: benötigte Funktion. Service-Role/Systemprozesse sind ausgenommen.
-- ---------------------------------------------------------------------
create or replace function private.require_personal_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e jsonb;
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if not exists (select 1 from public.organizations where id = new.organization_id and kind = 'personal') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if not coalesce((e ->> 'active')::boolean, false) then
    raise exception 'subscription_inactive' using errcode = '54000';
  end if;
  if not (e -> 'features') ? tg_argv[0] then
    raise exception 'plan_feature_missing' using errcode = '54000';
  end if;
  return new;
end $$;

create trigger personal_entitlement before insert on public.workout_sessions for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.workout_sets for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.body_measurements for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.goals for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.habits for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.habit_logs for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.activities for each row execute function private.require_personal_entitlement('self_tracking');
create trigger personal_entitlement before insert on public.nutrition_logs for each row execute function private.require_personal_entitlement('nutrition');
create trigger personal_entitlement before insert on public.water_logs for each row execute function private.require_personal_entitlement('nutrition');
create trigger personal_entitlement before insert on public.progress_photos for each row execute function private.require_personal_entitlement('progress_photos');

-- ---------------------------------------------------------------------
-- Coach-Checkout nur mit Coach-Tarifen (bisherige Logik unverändert, zusätzlich audience = 'coach')
-- ---------------------------------------------------------------------
create or replace function public.checkout_price(p_org uuid, p_plan text, p_interval public.plan_interval)
returns table (stripe_price_id text, amount_cents int, currency text, variant text, label text, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_plan uuid;
begin
  if not private.has_permission(p_org, 'billing.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_plan from public.subscription_plans where key = p_plan and archived_at is null and not contact_sales and audience = 'coach';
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

-- ---------------------------------------------------------------------
-- Nutzer: eigener persönlicher Bereich, Rechte und Checkout-Preis
-- ---------------------------------------------------------------------
create or replace function private.my_personal_org()
returns uuid language sql stable security definer set search_path = '' as $$
  select o.id from public.organizations o
  join public.organization_members m on m.organization_id = o.id and m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'client'
  where o.kind = 'personal' and o.created_by = (select auth.uid()) and o.status = 'active'
  limit 1;
$$;
revoke all on function private.my_personal_org() from public, anon;
grant execute on function private.my_personal_org() to authenticated;

create or replace function public.my_personal_entitlements()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := private.my_personal_org();
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.org_entitlements(v_org) || jsonb_build_object('organizationId', v_org,
    'hasCustomer', exists (select 1 from public.stripe_customers where organization_id = v_org),
    'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files where organization_id = v_org));
end $$;
revoke all on function public.my_personal_entitlements() from public, anon;
grant execute on function public.my_personal_entitlements() to authenticated;

create or replace function public.personal_checkout_price(p_plan text, p_interval public.plan_interval)
returns table (stripe_price_id text, amount_cents int, currency text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_org uuid := private.my_personal_org(); v_plan uuid;
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_plan from public.subscription_plans where key = p_plan and archived_at is null and audience = 'consumer' and is_public;
  if v_plan is null then return; end if;
  return query
    select pp.stripe_price_id, pp.amount_cents, pp.currency
    from public.plan_prices pp
    where pp.plan_id = v_plan and pp.interval = p_interval and pp.is_active and pp.stripe_price_id is not null and pp.amount_cents is not null;
end $$;
revoke all on function public.personal_checkout_price(text, public.plan_interval) from public, anon;
grant execute on function public.personal_checkout_price(text, public.plan_interval) to authenticated;
