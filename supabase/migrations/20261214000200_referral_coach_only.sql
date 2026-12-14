-- Empfehlungsprogramm: Coaches werden nur für neue Coaches belohnt, Missbrauch wird ausgeschlossen (14.12.2026).
--
-- Entscheidung Betreiber 14.12.2026:
-- * Geht die Gutschrift an eine Coach-Organisation (werbende Person ist Coach-Inhaber), zählt nur eine geworbene
--   Coach-Organisation mit Coach-Abo. Selbst-Tracker oder Klienten über den Coach-Link bringen keinen Gratismonat.
-- * Selbst-Tracker werden für jede neue zahlende Person belohnt (Selbst-Tracker oder Coach); ihre Gutschrift
--   (Nutzer-Tarif) ist nie höher als das, was die geworbene Person zahlt.
-- * Ausgeschlossen (Status 'ineligible' mit Grund): eigene Klienten, gemeinsame Organisation, dieselbe E-Mail
--   (auch mit +Zusatz oder Gmail-Punkten), dieselbe Zahlungsmethode (prüft der Systemjob über Stripe).
-- * Gutschrift höchstens in Höhe des Monatsbeitrags der geworbenen Organisation (Schalter reward_cap_to_referred).
-- * Bereits gutgeschriebene Empfehlungen bleiben unverändert (am 14.12.2026 gab es live keine).

alter table public.platform_referrals drop constraint if exists platform_referrals_status_check;
alter table public.platform_referrals add constraint platform_referrals_status_check
  check (status in ('registered', 'trial', 'qualified', 'rewarded', 'capped', 'void', 'ineligible'));
alter table public.platform_referrals add column ineligible_reason text
  check (ineligible_reason is null or ineligible_reason in ('not_coach', 'own_client', 'same_org', 'same_person', 'same_payment'));

update public.system_settings
   set value = value || '{"reward_cap_to_referred": true}'::jsonb
 where key = 'referral.program' and not (value ? 'reward_cap_to_referred');

create or replace function private.referral_flag(p_key text, p_default boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(((select value from public.system_settings where key = 'referral.program') ->> p_key)::boolean, p_default);
$$;

-- E-Mail vergleichbar machen: Kleinschreibung, +Zusatz entfernen, bei Gmail Punkte entfernen
create or replace function private.referral_email_key(p_email text)
returns text language plpgsql immutable set search_path = '' as $$
declare v_local text; v_domain text;
begin
  if p_email is null or position('@' in p_email) = 0 then return null; end if;
  v_local := split_part(lower(btrim(p_email)), '@', 1);
  v_domain := split_part(lower(btrim(p_email)), '@', 2);
  v_local := split_part(v_local, '+', 1);
  if v_domain in ('gmail.com', 'googlemail.com') then
    v_local := replace(v_local, '.', '');
    v_domain := 'gmail.com';
  end if;
  return v_local || '@' || v_domain;
end $$;

-- Grund, warum eine Empfehlung nicht belohnt wird (null = zulässig)
create or replace function private.referral_ineligible_reason(p_referrer uuid, p_referred uuid, p_referred_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_reward_kind text; v_referred_kind text;
begin
  select o.kind into v_reward_kind from public.organizations o where o.id = private.referral_reward_org(p_referrer);
  select o.kind into v_referred_kind from public.organizations o where o.id = p_referred_org;

  if private.referral_email_key((select email from auth.users where id = p_referrer))
     = private.referral_email_key((select email from auth.users where id = p_referred)) then
    return 'same_person';
  end if;
  -- Geworbene Person ist Klient/in in einer Organisation der werbenden Person
  if exists (
    select 1 from public.clients c
    join public.organization_members m on m.organization_id = c.organization_id and m.user_id = p_referrer
    where c.user_id = p_referred) then
    return 'own_client';
  end if;
  -- Gemeinsame Organisation (Team, Zweitorganisation) oder werbende Person ist Mitglied der geworbenen Organisation
  if exists (
    select 1 from public.organization_members a
    join public.organization_members b on b.organization_id = a.organization_id and b.user_id = p_referred
    where a.user_id = p_referrer)
     or exists (select 1 from public.organization_members m where m.organization_id = p_referred_org and m.user_id = p_referrer) then
    return 'same_org';
  end if;
  -- Coach-Gutschrift nur für eine neue Coach-Organisation
  if v_reward_kind = 'coach' and v_referred_kind is distinct from 'coach' then
    return 'not_coach';
  end if;
  return null;
end $$;

-- Hinweis: Ein Selbst-Tracker-Konto kann keine Coach-Organisation anlegen (account_type 'self', create_organization
-- lehnt ab). Ein Umhängen der Empfehlung auf eine spätere Coach-Organisation ist daher nicht nötig.

-- Rückgabetyp ändert sich (Konto der geworbenen Organisation für die Zahlungsmethoden-Prüfung)
drop function if exists public.referral_due_rewards(int);
create function public.referral_due_rewards(p_limit int default 50)
returns table (referral_id uuid, referrer_user_id uuid, reward_org_id uuid, stripe_customer_id text, amount_cents int, currency text,
               referred_stripe_customer_id text)
language plpgsql security definer set search_path = '' as $$
declare
  v_hold int := private.referral_setting('hold_days', 14);
  v_max int := private.referral_setting('max_per_year', 12);
  v_cap boolean := private.referral_flag('reward_cap_to_referred', true);
begin
  if not private.referral_enabled() then return; end if;

  -- 0) Ausschlüsse markieren (nur offene Empfehlungen; Gutgeschriebenes bleibt unverändert)
  update public.platform_referrals r
     set status = 'ineligible', ineligible_reason = x.reason
    from (
      select r2.id, private.referral_ineligible_reason(r2.referrer_user_id, r2.referred_user_id, r2.referred_org_id) as reason
      from public.platform_referrals r2
      where r2.status in ('trial', 'qualified') and r2.referred_org_id is not null
    ) x
   where r.id = x.id and x.reason is not null;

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

  -- 3) Fällig: werbende Person hat ein bezahltes Stripe-Abo (sonst wartet die Gutschrift).
  --    Betrag: Monatsbeitrag des eigenen Tarifs, höchstens der Monatsbeitrag des Tarifs der geworbenen Organisation.
  return query
  select r.id, r.referrer_user_id, o.org, c.stripe_customer_id,
    case when v_cap and rp.amount_cents is not null then least(pp.amount_cents, rp.amount_cents) else pp.amount_cents end,
    pp.currency, rc.stripe_customer_id
  from public.platform_referrals r
  cross join lateral (select private.referral_reward_org(r.referrer_user_id) as org) o
  join public.subscriptions s on s.organization_id = o.org
  join public.stripe_customers c on c.organization_id = o.org
  join public.plan_prices pp on pp.plan_id = s.plan_id and pp.interval = 'month' and pp.is_active and pp.amount_cents > 0
  left join public.subscriptions rs on rs.organization_id = r.referred_org_id
  left join public.plan_prices rp on rp.plan_id = rs.plan_id and rp.interval = 'month' and rp.is_active and rp.currency = pp.currency
  left join public.stripe_customers rc on rc.organization_id = r.referred_org_id
  where r.status = 'qualified' and o.org is not null
    and s.stripe_subscription_id is not null and not s.manual_grant and s.status in ('active', 'past_due', 'trialing')
    and private.referral_ineligible_reason(r.referrer_user_id, r.referred_user_id, r.referred_org_id) is null
  order by r.qualified_at
  limit least(greatest(p_limit, 1), 200);
end $$;
revoke all on function public.referral_due_rewards(int) from public, anon, authenticated;
grant execute on function public.referral_due_rewards(int) to service_role;

-- Systemjob: Empfehlung ausschließen (z. B. gleiche Zahlungsmethode laut Stripe)
create or replace function public.mark_referral_ineligible(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.platform_referrals set status = 'ineligible', ineligible_reason = p_reason
  where id = p_id and status in ('registered', 'trial', 'qualified');
end $$;
revoke all on function public.mark_referral_ineligible(uuid, text) from public, anon, authenticated;
grant execute on function public.mark_referral_ineligible(uuid, text) to service_role;

-- Eigene Empfehlungen: zusätzlich der Grund eines Ausschlusses (ohne Angaben zur geworbenen Person)
drop function if exists public.my_referrals();
create function public.my_referrals()
returns table (id uuid, status text, created_at timestamptz, qualified_at timestamptz, rewarded_at timestamptz, reward_cents int, reward_currency text,
               ineligible_reason text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.status, r.created_at, r.qualified_at, r.rewarded_at, r.reward_cents, r.reward_currency, r.ineligible_reason
  from public.platform_referrals r
  where r.referrer_user_id = (select auth.uid()) and r.status <> 'void'
  order by r.created_at desc
  limit 200;
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Für die Empfehlen-Seite: Wohin geht die Gutschrift? 'coach' (nur neue Coaches zählen), 'personal' oder null
create or replace function public.my_referral_audience()
returns text language sql stable security definer set search_path = '' as $$
  select o.kind from public.organizations o where o.id = private.referral_reward_org((select auth.uid()));
$$;
revoke all on function public.my_referral_audience() from public, anon;
grant execute on function public.my_referral_audience() to authenticated;

create or replace function public.admin_referral_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'registered', (select count(*) from public.platform_referrals where status in ('registered', 'trial')),
    'qualified', (select count(*) from public.platform_referrals where status = 'qualified'),
    'rewarded', (select count(*) from public.platform_referrals where status = 'rewarded'),
    'capped', (select count(*) from public.platform_referrals where status = 'capped'),
    'ineligible', (select count(*) from public.platform_referrals where status = 'ineligible'),
    'rewardCents', (select coalesce(sum(reward_cents), 0) from public.platform_referrals where status = 'rewarded'),
    'referrers', (select count(distinct referrer_user_id) from public.platform_referrals)
  );
end $$;
revoke all on function public.admin_referral_stats() from public, anon;
grant execute on function public.admin_referral_stats() to authenticated;
