-- Empfehlungsprogramm, Onboarding-Checkliste und Erinnerungen in der Testphase (12.12.2026).
--
-- Empfehlungsprogramm (Entscheidung Betreiber 12.12.2026):
-- * Jede Person (Coach oder Selbst-Tracker) hat einen persönlichen Empfehlungscode.
-- * Wer sich über den Link registriert, testet 14 statt 7 Tage.
-- * Werbende Person erhält einen Monatsbeitrag ihres aktuell gebuchten Tarifs als Guthaben (Stripe-Kundenguthaben),
--   sobald die geworbene Organisation bezahlt hat und seit 14 Tagen zahlende Kundin ist. Höchstens 12 Gutschriften
--   je werbender Person in 365 Tagen. Ohne bezahltes Abo wartet die Gutschrift, bis eines besteht.
-- * Schalter: feature_flags 'referral.program' (Super-Admin), Werte in system_settings 'referral.program'.
--
-- Empfehlungen sind personenbezogen (nicht mandantenbezogen): keine organization_id als Mandantenschlüssel,
-- kein direkter Tabellenzugriff für Nutzer – nur über RPCs, die ausschließlich eigene Daten ohne Namen liefern.

insert into public.feature_flags (key, description, enabled)
values ('referral.program', 'Empfehlungsprogramm (Gratismonat für Werbende, 14 Tage Test für Geworbene)', true)
on conflict (key) do nothing;

insert into public.system_settings (key, value)
values ('referral.program', '{"referred_trial_days": 14, "hold_days": 14, "max_per_year": 12}'::jsonb)
on conflict (key) do nothing;

create or replace function private.referral_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'referral.program'), false);
$$;

create or replace function private.referral_setting(p_key text, p_default int)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(((select value from public.system_settings where key = 'referral.program') ->> p_key)::int, p_default);
$$;

-- ---------------------------------------------------------------------
-- Codes und Empfehlungen
-- ---------------------------------------------------------------------
create table public.platform_referral_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);

create table public.platform_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users (id) on delete cascade,
  referred_user_id uuid not null unique references auth.users (id) on delete cascade,
  -- Organisation der geworbenen Person (Coach-Organisation oder persönlicher Bereich), sobald angelegt
  referred_org_id uuid references public.organizations (id) on delete set null,
  status text not null default 'registered' check (status in ('registered', 'trial', 'qualified', 'rewarded', 'capped', 'void')),
  qualified_at timestamptz,
  -- Gutschrift: Organisation der werbenden Person, Betrag, Stripe-Buchung
  reward_org_id uuid references public.organizations (id) on delete set null,
  reward_cents int check (reward_cents is null or reward_cents > 0),
  reward_currency text check (reward_currency is null or reward_currency ~ '^[A-Z]{3}$'),
  stripe_balance_txn text check (stripe_balance_txn is null or stripe_balance_txn ~ '^cbtxn_[A-Za-z0-9]+$'),
  rewarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referrer_user_id <> referred_user_id)
);
create index platform_referrals_referrer_idx on public.platform_referrals (referrer_user_id, created_at desc);
create index platform_referrals_open_idx on public.platform_referrals (status) where status in ('registered', 'trial', 'qualified');
create trigger platform_referrals_touch before update on public.platform_referrals for each row execute function private.touch_updated_at();

alter table public.platform_referral_codes enable row level security;
alter table public.platform_referrals enable row level security;
-- Keine Policies und keine Grants: Zugriff nur über die RPCs unten bzw. den Systemjob (service_role).
-- Super-Admins lesen die Übersicht über admin_referral_stats().

create or replace function private.generate_referral_code()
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
    exit when not exists (select 1 from public.platform_referral_codes where code = v);
  end loop;
  return v;
end $$;

-- Eigener Code (wird beim ersten Aufruf angelegt)
create or replace function public.my_referral_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_code text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not private.referral_enabled() then return null; end if;
  select code into v_code from public.platform_referral_codes where user_id = v_uid;
  if v_code is not null then return v_code; end if;
  insert into public.platform_referral_codes (user_id, code) values (v_uid, private.generate_referral_code())
  on conflict (user_id) do nothing;
  select code into v_code from public.platform_referral_codes where user_id = v_uid;
  return v_code;
end $$;
revoke all on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

-- Eigene Empfehlungen: nur Status und Datum, keine Namen oder Adressen der Geworbenen
create or replace function public.my_referrals()
returns table (id uuid, status text, created_at timestamptz, qualified_at timestamptz, rewarded_at timestamptz, reward_cents int, reward_currency text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.status, r.created_at, r.qualified_at, r.rewarded_at, r.reward_cents, r.reward_currency
  from public.platform_referrals r
  where r.referrer_user_id = (select auth.uid()) and r.status <> 'void'
  order by r.created_at desc
  limit 200;
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Öffentlich (Registrierungsseite ohne Anmeldung): Ist der Code gültig und das Programm aktiv? Liefert nur die Testtage.
create or replace function public.referral_code_bonus(p_code text)
returns int language sql stable security definer set search_path = '' as $$
  select case when private.referral_enabled()
    and exists (select 1 from public.platform_referral_codes where code = upper(btrim(p_code)))
    then private.referral_setting('referred_trial_days', 14) end;
$$;
revoke all on function public.referral_code_bonus(text) from public;
grant execute on function public.referral_code_bonus(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Registrierung: Empfehlungscode aus den Metadaten übernehmen
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_type text := new.raw_user_meta_data ->> 'account_type';
  v_ref text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  v_referrer uuid;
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
    where d.organization_id is null and d.published_at is not null
      -- Selbst-Tracker (Verbraucher) stimmen den Nutzungsbedingungen zu, alle anderen den AGB
      and d.kind in ('privacy', case when v_type = 'self' then 'consumer_terms' else 'terms' end)
      and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  end if;
  -- Empfehlung: nur bei aktivem Programm, gültigem Code und fremder Person
  if v_ref ~ '^[A-HJ-NP-Z2-9]{8}$' and private.referral_enabled() then
    select user_id into v_referrer from public.platform_referral_codes where code = v_ref;
    if v_referrer is not null and v_referrer <> new.id then
      insert into public.platform_referrals (referrer_user_id, referred_user_id) values (v_referrer, new.id)
      on conflict (referred_user_id) do nothing;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Testphase: Geworbene testen länger; Empfehlung mit der neuen Organisation verknüpfen
-- ---------------------------------------------------------------------
create or replace function private.start_trial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cfg jsonb; v_plan uuid; v_days int; v_ref uuid;
begin
  if new.kind = 'personal' then
    select value into v_cfg from public.system_settings where key = 'billing.consumer_trial';
    select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'consumer_basic') and audience = 'consumer';
  else
    select value into v_cfg from public.system_settings where key = 'billing.trial';
    select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'business') and audience = 'coach';
  end if;
  if v_plan is null then return new; end if;
  v_days := coalesce((v_cfg ->> 'days')::int, 7);

  -- Nur die erste Organisation der geworbenen Person zählt
  if new.created_by is not null and private.referral_enabled() then
    update public.platform_referrals set referred_org_id = new.id, status = 'trial'
    where referred_user_id = new.created_by and referred_org_id is null and status = 'registered'
    returning id into v_ref;
    if v_ref is not null then
      v_days := greatest(v_days, private.referral_setting('referred_trial_days', 14));
    end if;
  end if;

  insert into public.subscriptions (organization_id, plan_id, status, trial_end)
  values (new.id, v_plan, 'trialing', now() + make_interval(days => v_days))
  on conflict (organization_id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Gutschriften (Systemjob): Empfehlungen qualifizieren und fällige Gutschriften liefern
-- ---------------------------------------------------------------------
-- Organisation, auf die eine Gutschrift gebucht wird: eigene Coach-Organisation (Inhaber), sonst persönlicher Bereich
create or replace function private.referral_reward_org(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.organization_id from public.organization_members m
       join public.organizations o on o.id = m.organization_id and o.kind = 'coach' and o.status = 'active'
      where m.user_id = p_user and m.role = 'owner' order by m.created_at limit 1),
    (select o.id from public.organizations o where o.created_by = p_user and o.kind = 'personal' and o.status = 'active')
  );
$$;

create or replace function public.referral_due_rewards(p_limit int default 50)
returns table (referral_id uuid, referrer_user_id uuid, reward_org_id uuid, stripe_customer_id text, amount_cents int, currency text)
language plpgsql security definer set search_path = '' as $$
declare v_hold int := private.referral_setting('hold_days', 14); v_max int := private.referral_setting('max_per_year', 12);
begin
  if not private.referral_enabled() then return; end if;

  -- 1) Qualifizieren: geworbene Organisation hat eine bezahlte Rechnung, die mindestens hold_days alt ist,
  --    und ihr Stripe-Abo läuft weiter (nicht gekündigt, nicht manuell freigeschaltet).
  update public.platform_referrals r set status = 'qualified', qualified_at = now()
  where r.status in ('registered', 'trial') and r.referred_org_id is not null
    and exists (
      select 1 from public.billing_invoices i
      where i.organization_id = r.referred_org_id and i.status = 'paid' and i.amount_paid > 0
        and i.created_at <= now() - make_interval(days => v_hold))
    and exists (
      select 1 from public.subscriptions s
      where s.organization_id = r.referred_org_id and s.stripe_subscription_id is not null and not s.manual_grant
        and s.status in ('active', 'trialing') and not s.cancel_at_period_end);

  -- 2) Obergrenze: mehr als max_per_year Gutschriften in 365 Tagen → 'capped'
  update public.platform_referrals r set status = 'capped'
  where r.status = 'qualified'
    and (select count(*) from public.platform_referrals x
          where x.referrer_user_id = r.referrer_user_id and x.status = 'rewarded' and x.rewarded_at > now() - interval '365 days') >= v_max;

  -- 3) Fällig: werbende Person hat ein bezahltes Stripe-Abo (sonst wartet die Gutschrift)
  return query
  select r.id, r.referrer_user_id, o.org, c.stripe_customer_id, pp.amount_cents, pp.currency
  from public.platform_referrals r
  cross join lateral (select private.referral_reward_org(r.referrer_user_id) as org) o
  join public.subscriptions s on s.organization_id = o.org
  join public.stripe_customers c on c.organization_id = o.org
  join public.plan_prices pp on pp.plan_id = s.plan_id and pp.interval = 'month' and pp.is_active and pp.amount_cents > 0
  where r.status = 'qualified' and o.org is not null
    and s.stripe_subscription_id is not null and not s.manual_grant and s.status in ('active', 'past_due', 'trialing')
  order by r.qualified_at
  limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.referral_due_rewards(int) from public, anon, authenticated;
grant execute on function public.referral_due_rewards(int) to service_role;

create or replace function public.complete_referral_reward(p_id uuid, p_org uuid, p_cents int, p_currency text, p_txn text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  update public.platform_referrals set status = 'rewarded', rewarded_at = now(), reward_org_id = p_org,
    reward_cents = p_cents, reward_currency = upper(p_currency), stripe_balance_txn = p_txn
  where id = p_id and status = 'qualified'
  returning referrer_user_id into v_user;
  if v_user is null then return; end if;
  -- Hinweis an die werbende Person (ohne Angaben zur geworbenen Person)
  insert into public.notifications (organization_id, user_id, category, type_key, link, dedupe_key)
  values (p_org, v_user, 'system', 'referral.rewarded', null, 'referral:' || p_id::text)
  on conflict (user_id, dedupe_key) do nothing;
  perform private.write_audit(p_org, 'referral.rewarded', 'referral', p_id::text);
end $$;
revoke all on function public.complete_referral_reward(uuid, uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.complete_referral_reward(uuid, uuid, int, text, text) to service_role;

-- Super-Admin: Kennzahlen ohne Personenbezug
create or replace function public.admin_referral_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'registered', (select count(*) from public.platform_referrals where status in ('registered', 'trial')),
    'qualified', (select count(*) from public.platform_referrals where status = 'qualified'),
    'rewarded', (select count(*) from public.platform_referrals where status = 'rewarded'),
    'capped', (select count(*) from public.platform_referrals where status = 'capped'),
    'rewardCents', (select coalesce(sum(reward_cents), 0) from public.platform_referrals where status = 'rewarded'),
    'referrers', (select count(distinct referrer_user_id) from public.platform_referrals)
  );
end $$;
revoke all on function public.admin_referral_stats() from public, anon;
grant execute on function public.admin_referral_stats() to authenticated;

-- ---------------------------------------------------------------------
-- Onboarding-Checkliste (Coach-Organisationen und persönliche Bereiche), aus echten Daten berechnet
-- ---------------------------------------------------------------------
create or replace function private.onboarding_steps(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.organizations; v_client uuid; v_paid boolean;
begin
  select * into o from public.organizations where id = p_org;
  if o.id is null then return '[]'::jsonb; end if;
  select (s.status = 'active' or (s.stripe_subscription_id is not null and s.status in ('active', 'past_due', 'trialing')))
    into v_paid from public.subscriptions s where s.organization_id = p_org;
  if o.kind = 'personal' then
    select id into v_client from public.clients where organization_id = p_org and user_id = o.created_by limit 1;
    return jsonb_build_array(
      jsonb_build_object('key', 'workout', 'done', exists (select 1 from public.workout_sessions where client_id = v_client and status = 'completed')),
      jsonb_build_object('key', 'measurement', 'done', exists (select 1 from public.body_measurements where client_id = v_client)),
      jsonb_build_object('key', 'habit', 'done', exists (select 1 from public.habits where client_id = v_client)),
      jsonb_build_object('key', 'plan', 'done', coalesce(v_paid, false))
    );
  end if;
  return jsonb_build_array(
    jsonb_build_object('key', 'profile', 'done', o.legal_name is not null and o.city is not null),
    jsonb_build_object('key', 'firstClient', 'done', exists (select 1 from public.clients where organization_id = p_org)),
    jsonb_build_object('key', 'firstProgram', 'done', exists (select 1 from public.workout_programs where organization_id = p_org and archived_at is null)),
    jsonb_build_object('key', 'checkins', 'done', exists (select 1 from public.checkin_schedules where organization_id = p_org)),
    jsonb_build_object('key', 'plan', 'done', coalesce(v_paid, false))
  );
end $$;

-- Für die Oberfläche: Inhaber einer Coach-Organisation bzw. Person des persönlichen Bereichs
create or replace function public.my_onboarding(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.has_org_role(p_org, array['owner']::public.org_role[])
          or exists (select 1 from public.organizations where id = p_org and kind = 'personal' and created_by = (select auth.uid()))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.onboarding_steps(p_org);
end $$;
revoke all on function public.my_onboarding(uuid) from public, anon;
grant execute on function public.my_onboarding(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Erinnerungen in der Testphase: Tag 3 und Tag 6 (bei längerer Testphase: 1 Tag vor Ende)
-- ---------------------------------------------------------------------
create table public.trial_reminders (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  stage smallint not null check (stage in (3, 6)),
  sent_at timestamptz not null default now(),
  primary key (organization_id, stage)
);
alter table public.trial_reminders enable row level security;
-- Nur Systemjob; keine Policies/Grants für Nutzer.

create or replace function public.claim_trial_reminders(p_limit int default 100)
returns table (organization_id uuid, user_id uuid, kind text, stage smallint, trial_end timestamptz, locale text, steps jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with cand as (
    select s.organization_id as org, o.created_by as uid, o.kind as okind, s.trial_end as tend,
      case
        when s.trial_end - now() <= interval '1 day' then 6::smallint
        when now() >= s.created_at + interval '3 days' and s.trial_end - now() > interval '36 hours' then 3::smallint
      end as st
    from public.subscriptions s
    join public.organizations o on o.id = s.organization_id and o.status = 'active' and not o.is_demo
    where s.status = 'trialing' and s.stripe_subscription_id is null and not s.manual_grant
      and s.trial_end is not null and s.trial_end > now() and o.created_by is not null
  ), ins as (
    insert into public.trial_reminders (organization_id, stage)
    select c.org, c.st from cand c
    where c.st is not null
      and not exists (select 1 from public.trial_reminders t where t.organization_id = c.org and t.stage = c.st)
    order by c.tend
    limit least(greatest(p_limit, 1), 500)
    on conflict do nothing
    returning trial_reminders.organization_id, trial_reminders.stage
  )
  select c.org, c.uid, c.okind, i.stage, c.tend, coalesce(p.locale, 'de'), private.onboarding_steps(c.org)
  from ins i
  join cand c on c.org = i.organization_id
  left join public.profiles p on p.id = c.uid;
end $$;
revoke all on function public.claim_trial_reminders(int) from public, anon, authenticated;
grant execute on function public.claim_trial_reminders(int) to service_role;

-- Bereits laufende Testphasen: Tag-3-Erinnerung nicht nachholen, wenn Tag 3 schon länger als einen Tag zurückliegt
insert into public.trial_reminders (organization_id, stage)
select s.organization_id, 3 from public.subscriptions s
where s.status = 'trialing' and s.created_at < now() - interval '4 days'
on conflict do nothing;
