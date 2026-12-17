-- Admin-Auswertungen für den Plattformbetreiber (nur Super-Admin):
-- * Herkunft neuer Konten (freiwillige Angabe bei der Registrierung, UTM-Parameter des Registrierungslinks)
-- * Umsatzübersicht mit Verlauf, Prognose-Grundlagen und Kleinunternehmer-Grenze
-- * Kunden-Trichter nach Quelle, Kosten und Marge je Organisation, Funktionsnutzung
-- * Handlungsliste (auslaufende Testphasen, fehlgeschlagene Zahlungen) mit manueller Erinnerung
-- * Wochenbericht per E-Mail (Kennzahlen ohne personenbezogene Daten)
-- Alle Auswertungen schließen Demo-Organisationen aus.

-- ---------------------------------------------------------------------
-- Herkunft neuer Konten
-- ---------------------------------------------------------------------
create table public.signup_attribution (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text check (source in ('instagram', 'tiktok', 'facebook', 'youtube', 'google', 'article', 'friend', 'coach', 'other')),
  utm_source text check (utm_source ~ '^[a-z0-9._-]{1,40}$'),
  utm_medium text check (utm_medium ~ '^[a-z0-9._-]{1,40}$'),
  utm_campaign text check (utm_campaign ~ '^[a-z0-9._-]{1,60}$'),
  created_at timestamptz not null default now()
);
alter table public.signup_attribution enable row level security;
revoke all on public.signup_attribution from anon, authenticated;
grant select on public.signup_attribution to authenticated;
create policy signup_attribution_admin_read on public.signup_attribution for select to authenticated using (private.is_super_admin());

-- Bereinigt einen UTM-Wert (klein, nur erlaubte Zeichen, gekürzt); ungültig -> null
create or replace function private.clean_utm(p text, p_max int)
returns text language sql immutable set search_path = '' as $$
  select case when v ~ ('^[a-z0-9._-]{1,' || p_max || '}$') then v end
  from (select left(regexp_replace(lower(btrim(coalesce(p, ''))), '[^a-z0-9._-]', '', 'g'), p_max) as v) x
$$;

create or replace function private.clean_signup_source(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p in ('instagram', 'tiktok', 'facebook', 'youtube', 'google', 'article', 'friend', 'coach', 'other') then p end
$$;

-- Registrierung per E-Mail: Angaben kommen aus den Metadaten. Fehler dürfen die Registrierung nie verhindern.
create or replace function private.record_signup_attribution()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_source text := private.clean_signup_source(m ->> 'signup_source');
  v_us text := private.clean_utm(m ->> 'utm_source', 40);
  v_um text := private.clean_utm(m ->> 'utm_medium', 40);
  v_uc text := private.clean_utm(m ->> 'utm_campaign', 60);
begin
  if v_source is not null or v_us is not null or v_um is not null or v_uc is not null then
    insert into public.signup_attribution (user_id, source, utm_source, utm_medium, utm_campaign)
    values (new.id, v_source, v_us, v_um, v_uc) on conflict (user_id) do nothing;
  end if;
  return new;
exception when others then
  return new;
end $$;

create trigger on_auth_user_attribution after insert on auth.users
  for each row execute function private.record_signup_attribution();

-- Registrierung mit Google/Apple: Angabe nach dem Abschluss, nur einmal und nur in den ersten 24 Stunden
create or replace function public.record_signup_source(p_source text, p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_source text := private.clean_signup_source(p_source);
  v_us text := private.clean_utm(p_utm_source, 40);
  v_um text := private.clean_utm(p_utm_medium, 40);
  v_uc text := private.clean_utm(p_utm_campaign, 60);
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if v_source is null and v_us is null and v_um is null and v_uc is null then return; end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.created_at > now() - interval '24 hours') then return; end if;
  insert into public.signup_attribution (user_id, source, utm_source, utm_medium, utm_campaign)
  values (v_uid, v_source, v_us, v_um, v_uc) on conflict (user_id) do nothing;
end $$;
revoke all on function public.record_signup_source(text, text, text, text) from public, anon;
grant execute on function public.record_signup_source(text, text, text, text) to authenticated;

-- Quelle eines Kontos (Priorität: Empfehlung, Gutschein, UTM, eigene Angabe)
create or replace function private.account_source(p_user uuid, p_org uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select 'referral' from public.platform_referrals r where r.referred_user_id = p_user limit 1),
    (select 'promo' from public.promo_code_redemptions r where r.organization_id = p_org limit 1),
    (select 'utm:' || a.utm_source from public.signup_attribution a where a.user_id = p_user and a.utm_source is not null),
    (select a.source from public.signup_attribution a where a.user_id = p_user and a.source is not null),
    'unknown')
$$;

-- ---------------------------------------------------------------------
-- Gemeinsame Bausteine
-- ---------------------------------------------------------------------
-- Monatlicher Abo-Betrag (Cent) einer Organisation; null ohne zahlendes Abo
create or replace function private.org_mrr_cents(p_org uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when s.interval = 'year' then round(pp.amount_cents / 12.0)::int else pp.amount_cents end
  from public.subscriptions s
  join public.plan_prices pp on pp.plan_id = s.plan_id and pp.interval = coalesce(s.interval, 'month') and pp.is_active
  where s.organization_id = p_org and s.status = 'active' and not s.manual_grant
$$;

-- Plattform-Umsatz (bezahlte Rechnungen) im Kalenderjahr, deutsche Zeit
create or replace function private.platform_paid_in_year(p_year int)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.amount_paid), 0)::bigint
  from public.billing_invoices i join public.organizations o on o.id = i.organization_id and not o.is_demo
  where i.status = 'paid' and extract(year from (i.created_at at time zone 'Europe/Berlin')) = p_year
$$;

-- ---------------------------------------------------------------------
-- Umsatzübersicht
-- ---------------------------------------------------------------------
create or replace function public.admin_revenue_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_year int := extract(year from (now() at time zone 'Europe/Berlin'))::int;
  r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  with paying as (
    select o.id, o.kind, private.org_mrr_cents(o.id) as mrr
    from public.organizations o where not o.is_demo and o.status <> 'deleted'
  ),
  months as (
    select to_char(date_trunc('month', (i.created_at at time zone 'Europe/Berlin')), 'YYYY-MM') as month, sum(i.amount_paid)::bigint as paid
    from public.billing_invoices i join public.organizations o on o.id = i.organization_id and not o.is_demo
    where i.status = 'paid' and i.created_at > now() - interval '25 months'
    group by 1
  ),
  first_paid as (
    select i.organization_id, o.kind, min(i.created_at) as at
    from public.billing_invoices i join public.organizations o on o.id = i.organization_id and not o.is_demo
    where i.status = 'paid' and i.amount_paid > 0 group by 1, 2
  ),
  churned as (
    select s.organization_id, o.kind, s.canceled_at as at
    from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo
    where s.canceled_at is not null and not s.manual_grant
      and exists (select 1 from first_paid f where f.organization_id = s.organization_id)
  )
  select jsonb_build_object(
    'year', v_year,
    'mrrCents', (select coalesce(sum(mrr), 0) from paying),
    'mrrCoachCents', (select coalesce(sum(mrr), 0) from paying where kind = 'coach'),
    'mrrSelfCents', (select coalesce(sum(mrr), 0) from paying where kind = 'personal'),
    'payingCoaches', (select count(*) from paying where kind = 'coach' and mrr is not null),
    'payingSelf', (select count(*) from paying where kind = 'personal' and mrr is not null),
    'manualGrants', (select count(*) from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo where s.status = 'active' and s.manual_grant),
    'trialing', (select count(*) from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo where s.status = 'trialing'),
    'paidThisYearCents', private.platform_paid_in_year(v_year),
    'paidLastYearCents', private.platform_paid_in_year(v_year - 1),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'paidCents', paid) order by month), '[]'::jsonb) from months),
    -- Letzte 6 abgeschlossene Monate: neue Zahlende und Kündigungen je Kontoart (Grundlage der Prognose-Regler)
    'recent', (
      select jsonb_agg(jsonb_build_object(
        'month', to_char(m, 'YYYY-MM'),
        'newCoaches', (select count(*) from first_paid f where f.kind = 'coach' and date_trunc('month', f.at at time zone 'Europe/Berlin') = m),
        'newSelf', (select count(*) from first_paid f where f.kind = 'personal' and date_trunc('month', f.at at time zone 'Europe/Berlin') = m),
        'churnCoaches', (select count(*) from churned c where c.kind = 'coach' and date_trunc('month', c.at at time zone 'Europe/Berlin') = m),
        'churnSelf', (select count(*) from churned c where c.kind = 'personal' and date_trunc('month', c.at at time zone 'Europe/Berlin') = m)
      ) order by m)
      from generate_series(date_trunc('month', now() at time zone 'Europe/Berlin') - interval '6 months',
                           date_trunc('month', now() at time zone 'Europe/Berlin') - interval '1 month', interval '1 month') m
    ),
    'prices', (
      select coalesce(jsonb_object_agg(p.key, pp.amount_cents), '{}'::jsonb)
      from public.subscription_plans p join public.plan_prices pp on pp.plan_id = p.id and pp.interval = 'month' and pp.is_active
    ),
    'smallBusiness', coalesce((select value from public.system_settings where key = 'tax.small_business'), '{}'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_revenue_overview() from public, anon;
grant execute on function public.admin_revenue_overview() to authenticated;

-- ---------------------------------------------------------------------
-- Kunden-Trichter nach Quelle
-- ---------------------------------------------------------------------
create or replace function public.admin_funnel(p_days int default 90, p_kind text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 7 and 730 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if p_kind is not null and p_kind not in ('coach', 'personal') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  return coalesce((
    with base as (
      select o.id, o.kind, o.created_by, o.created_at, private.account_source(o.created_by, o.id) as source,
        case o.kind
          when 'coach' then exists (select 1 from public.clients c where c.organization_id = o.id and c.status <> 'archived')
          else exists (select 1 from public.workout_sessions w where w.organization_id = o.id)
            or exists (select 1 from public.nutrition_logs n where n.organization_id = o.id)
        end as active,
        exists (select 1 from public.billing_invoices i where i.organization_id = o.id and i.status = 'paid' and i.amount_paid > 0) as paid,
        private.org_mrr_cents(o.id) is not null as paying
      from public.organizations o
      where not o.is_demo and o.status <> 'deleted' and o.created_by is not null
        and o.created_at > now() - make_interval(days => p_days)
        and (p_kind is null or o.kind = p_kind)
    )
    select jsonb_agg(jsonb_build_object(
      'source', source, 'registered', registered, 'active', active, 'paid', paid, 'paying', paying, 'coaches', coaches, 'self', self
    ) order by registered desc, source)
    from (
      select source, count(*) registered, count(*) filter (where active) active, count(*) filter (where paid) paid,
        count(*) filter (where paying) paying, count(*) filter (where kind = 'coach') coaches, count(*) filter (where kind = 'personal') self
      from base group by source
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_funnel(int, text) from public, anon;
grant execute on function public.admin_funnel(int, text) to authenticated;

-- ---------------------------------------------------------------------
-- Kosten und Marge je Organisation (KI-Aufrufe; Schätzpreise je Aufruf im Code)
-- ---------------------------------------------------------------------
create or replace function public.admin_org_costs(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 7 and 365 then raise exception 'invalid_days' using errcode = '22023'; end if;
  return coalesce((
    with ai as (
      select organization_id, feature, count(*) n from public.ai_usage_events where created_at > now() - make_interval(days => p_days) group by 1, 2
      union all
      select organization_id, 'menu_scan', count(*) from public.menu_scan_usage where created_at > now() - make_interval(days => p_days) group by 1
      union all
      select organization_id, 'fridge_recipe', count(*) from public.fridge_recipe_usage where created_at > now() - make_interval(days => p_days) group by 1
    ),
    ai_org as (select organization_id, jsonb_object_agg(feature, n) calls, sum(n) total from ai group by 1)
    select jsonb_agg(row_to_json(x) order by x."aiCalls" desc, x."mrrCents" desc nulls last)
    from (
      select o.id, o.name, o.kind, p.key as plan, s.status, s.manual_grant as "manualGrant",
        private.org_mrr_cents(o.id) as "mrrCents",
        coalesce(a.calls, '{}'::jsonb) as calls, coalesce(a.total, 0) as "aiCalls",
        (select count(*) from public.clients c where c.organization_id = o.id and c.status = 'active') as "activeClients",
        (select coalesce(sum(f.size_bytes), 0) from public.files f where f.organization_id = o.id) as "storageBytes"
      from public.organizations o
      left join public.subscriptions s on s.organization_id = o.id
      left join public.subscription_plans p on p.id = s.plan_id
      left join ai_org a on a.organization_id = o.id
      where not o.is_demo and o.status <> 'deleted'
        and (a.total > 0 or private.org_mrr_cents(o.id) is not null or s.manual_grant)
      limit 500
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_org_costs(int) from public, anon;
grant execute on function public.admin_org_costs(int) to authenticated;

-- ---------------------------------------------------------------------
-- Handlungsliste: auslaufende Testphasen und Zahlungsprobleme
-- ---------------------------------------------------------------------
create table public.admin_reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('trial_ending', 'payment_failed')),
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index admin_reminders_org_idx on public.admin_reminders (organization_id, kind, created_at desc);
alter table public.admin_reminders enable row level security;
revoke all on public.admin_reminders from anon, authenticated;
grant select on public.admin_reminders to authenticated;
create policy admin_reminders_admin_read on public.admin_reminders for select to authenticated using (private.is_super_admin());

create or replace function public.admin_action_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'trials', coalesce((
      select jsonb_agg(row_to_json(x) order by x."trialEnd")
      from (
        select o.id, o.name, o.kind, s.trial_end as "trialEnd", pr.full_name as "ownerName", u.email as "ownerEmail",
          (select max(t.sent_at) from public.trial_reminders t where t.organization_id = o.id) as "autoReminderAt",
          (select max(r.created_at) from public.admin_reminders r where r.organization_id = o.id and r.kind = 'trial_ending') as "manualReminderAt",
          case o.kind
            when 'coach' then (select count(*) from public.clients c where c.organization_id = o.id and c.status <> 'archived')
            else (select count(*) from public.workout_sessions w where w.organization_id = o.id) + (select count(*) from public.nutrition_logs n where n.organization_id = o.id)
          end as activity
        from public.subscriptions s
        join public.organizations o on o.id = s.organization_id and not o.is_demo and o.status = 'active'
        left join public.profiles pr on pr.id = o.created_by
        left join auth.users u on u.id = o.created_by
        where s.status = 'trialing' and s.trial_end between now() - interval '2 days' and now() + interval '3 days'
        limit 200
      ) x), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(row_to_json(x) order by x."since" desc nulls last)
      from (
        select o.id, o.name, o.kind, s.status, p.key as plan, pr.full_name as "ownerName", u.email as "ownerEmail",
          (select sum(i.amount_due - i.amount_paid) from public.billing_invoices i where i.organization_id = o.id and i.status in ('open', 'uncollectible')) as "openCents",
          (select min(i.created_at) from public.billing_invoices i where i.organization_id = o.id and i.status in ('open', 'uncollectible')) as since,
          (select max(r.created_at) from public.admin_reminders r where r.organization_id = o.id and r.kind = 'payment_failed') as "manualReminderAt"
        from public.subscriptions s
        join public.organizations o on o.id = s.organization_id and not o.is_demo and o.status <> 'deleted'
        left join public.subscription_plans p on p.id = s.plan_id
        left join public.profiles pr on pr.id = o.created_by
        left join auth.users u on u.id = o.created_by
        where s.status in ('past_due', 'unpaid', 'incomplete')
           or exists (select 1 from public.billing_invoices i where i.organization_id = o.id and i.status = 'open' and i.attempted_at is not null)
        limit 200
      ) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_action_list() from public, anon;
grant execute on function public.admin_action_list() to authenticated;

-- Erinnerung an den Inhaber einer Organisation einreihen (höchstens eine je Art in 72 Stunden).
-- p_bodies: {"de": "...", "en": "...", "tr": "..."}; gewählt wird die Sprache des Empfängers.
create or replace function public.admin_queue_reminder(p_org uuid, p_kind text, p_subject_key text, p_bodies jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_locale text;
  v_body text;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('trial_ending', 'payment_failed') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_subject_key !~ '^emails\.reminder\.(trial|payment)\.subject$' then raise exception 'invalid_subject' using errcode = '22023'; end if;
  select o.created_by into v_owner from public.organizations o where o.id = p_org and not o.is_demo and o.status <> 'deleted';
  if v_owner is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.admin_reminders r where r.organization_id = p_org and r.kind = p_kind and r.created_at > now() - interval '72 hours') then
    raise exception 'reminder_recent' using errcode = 'P0001';
  end if;
  select coalesce(pr.locale, 'de') into v_locale from public.profiles pr where pr.id = v_owner;
  v_locale := case when v_locale in ('de', 'en', 'tr') then v_locale else 'de' end;
  v_body := coalesce(p_bodies ->> v_locale, p_bodies ->> 'de');
  if v_body is null or char_length(v_body) not between 1 and 4000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  insert into public.email_outbox (organization_id, to_user_id, locale, subject_key, body)
  values (p_org, v_owner, v_locale, p_subject_key, v_body);
  insert into public.admin_reminders (organization_id, kind, sent_by) values (p_org, p_kind, auth.uid());
end $$;
revoke all on function public.admin_queue_reminder(uuid, text, text, jsonb) from public, anon;
grant execute on function public.admin_queue_reminder(uuid, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- Funktionsnutzung: Organisationen mit mindestens einem Eintrag je Bereich im Zeitraum
-- ---------------------------------------------------------------------
create or replace function public.admin_feature_usage(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_since timestamptz;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 7 and 365 then raise exception 'invalid_days' using errcode = '22023'; end if;
  v_since := now() - make_interval(days => p_days);
  return (
    with ev as (
      select 'training' m, organization_id o from public.workout_sessions where created_at > v_since
      union all select 'nutrition', organization_id from public.nutrition_logs where created_at > v_since
      union all select 'checkins', organization_id from public.checkins where submitted_at > v_since
      union all select 'messages', organization_id from public.messages where created_at > v_since
      union all select 'progressPhotos', organization_id from public.progress_photos where created_at > v_since
      union all select 'measurements', organization_id from public.body_measurements where created_at > v_since
      union all select 'appointments', organization_id from public.appointments where created_at > v_since
      union all select 'community', organization_id from public.community_posts where created_at > v_since
      union all select 'challenges', organization_id from public.challenge_entries where created_at > v_since
      union all select 'mealPhotos', organization_id from public.meal_photos where created_at > v_since
      union all select 'running', organization_id from public.activity_tracks where created_at > v_since
      union all select 'running', organization_id from public.running_plans where created_at > v_since
      union all select 'circuits', organization_id from public.client_circuits where created_at > v_since
      union all select 'shopping', organization_id from public.client_shopping_lists where created_at > v_since
      union all select 'fasting', organization_id from public.fasting_sessions where created_at > v_since
      union all select 'recovery', organization_id from public.recovery_logs where created_at > v_since
      union all select 'dailyCheck', organization_id from public.daily_checks where created_at > v_since
      union all select 'contracts', organization_id from public.coaching_contracts where created_at > v_since
      union all select 'payments', organization_id from public.coaching_payments where created_at > v_since
      union all select 'leads', organization_id from public.leads where created_at > v_since
      union all select 'courses', organization_id from public.course_enrollments where created_at > v_since
      union all select 'liveSessions', organization_id from public.live_sessions where created_at > v_since
      union all select 'videoAnalysis', organization_id from public.video_analyses where created_at > v_since
      union all select 'reports', organization_id from public.client_reports where created_at > v_since
      union all select 'automations', organization_id from public.automation_runs where created_at > v_since
      union all select 'broadcasts', organization_id from public.message_broadcasts where created_at > v_since
      union all select 'assessments', organization_id from public.assessments where created_at > v_since
      union all select 'labValues', organization_id from public.lab_results where created_at > v_since
      union all select 'cycle', organization_id from public.cycle_entries where created_at > v_since
      union all select 'substitution', organization_id from public.coach_substitutions where created_at > v_since
      union all select 'socialPost', organization_id from public.client_social_consents where created_at > v_since
      union all select 'packageBooking', organization_id from public.package_bookings where created_at > v_since
      union all select 'voiceCheckin', organization_id from public.checkin_voice_notes where created_at > v_since
      union all select 'menuScan', organization_id from public.menu_scan_usage where created_at > v_since
      union all select 'fridgeRecipe', organization_id from public.fridge_recipe_usage where created_at > v_since
      union all select 'ai:' || feature, organization_id from public.ai_usage_events where created_at > v_since
    ),
    ev2 as (select ev.m, ev.o, org.kind from ev join public.organizations org on org.id = ev.o and not org.is_demo)
    select jsonb_build_object(
      'activeOrgs', (select count(distinct o) from ev2),
      'activeCoachOrgs', (select count(distinct o) from ev2 where kind = 'coach'),
      'activeSelfOrgs', (select count(distinct o) from ev2 where kind = 'personal'),
      'modules', coalesce((select jsonb_agg(jsonb_build_object('module', m, 'orgs', orgs, 'coachOrgs', co, 'selfOrgs', so, 'events', n) order by orgs desc, n desc)
        from (select m, count(distinct o) orgs, count(distinct o) filter (where kind = 'coach') co, count(distinct o) filter (where kind = 'personal') so, count(*) n
              from ev2 group by m) x), '[]'::jsonb)
    )
  );
end $$;
revoke all on function public.admin_feature_usage(int) from public, anon;
grant execute on function public.admin_feature_usage(int) to authenticated;

-- ---------------------------------------------------------------------
-- Gutschein-Auswertung: zusätzlich zahlende, gekündigte und Monatsumsatz je Code
-- ---------------------------------------------------------------------
create or replace function public.admin_promo_code_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
      select c.id, c.code, c.campaign, c.audience, c.percent_off as "percentOff", c.amount_off_cents as "amountOffCents", c.currency,
        c.duration, c.duration_months as "durationMonths", c.max_redemptions as "maxRedemptions", c.expires_at as "expiresAt",
        c.first_time_only as "firstTimeOnly", c.livemode, c.active, c.created_at,
        (select count(*) from public.promo_code_redemptions r where r.promo_code_id = c.id) as redemptions,
        (select count(*) from public.promo_code_redemptions r
           join public.subscriptions s on s.stripe_subscription_id = r.stripe_subscription_id
          where r.promo_code_id = c.id and s.status in ('active', 'trialing', 'past_due')) as "activeSubscriptions",
        (select count(*) from public.promo_code_redemptions r
           join public.subscriptions s on s.stripe_subscription_id = r.stripe_subscription_id
          where r.promo_code_id = c.id and s.status = 'active' and not s.manual_grant) as "payingSubscriptions",
        (select count(*) from public.promo_code_redemptions r
           join public.subscriptions s on s.stripe_subscription_id = r.stripe_subscription_id
          where r.promo_code_id = c.id and (s.canceled_at is not null or s.status = 'canceled')) as "canceledSubscriptions",
        (select coalesce(sum(private.org_mrr_cents(r.organization_id)), 0) from public.promo_code_redemptions r where r.promo_code_id = c.id) as "mrrCents",
        (select coalesce(sum(i.amount_paid), 0) from public.promo_code_redemptions r
           join public.billing_invoices i on i.organization_id = r.organization_id
            and i.status = 'paid' and i.created_at >= r.created_at - interval '1 hour'
          where r.promo_code_id = c.id) as "revenueCents",
        (select coalesce(sum(r.amount_discount_cents), 0) from public.promo_code_redemptions r where r.promo_code_id = c.id) as "firstDiscountCents"
      from public.promo_codes c
      limit 500
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_promo_code_stats() from public, anon;
grant execute on function public.admin_promo_code_stats() to authenticated;

-- ---------------------------------------------------------------------
-- Wochenbericht: Kennzahlen (Super-Admin zur Vorschau, Systemjob zum Versand)
-- ---------------------------------------------------------------------
create or replace function public.admin_weekly_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_year int := extract(year from (now() at time zone 'Europe/Berlin'))::int;
  r jsonb;
begin
  if not (private.is_super_admin() or (select auth.role()) = 'service_role') then raise exception 'forbidden' using errcode = '42501'; end if;
  with paying as (
    select o.id, o.kind, private.org_mrr_cents(o.id) mrr from public.organizations o where not o.is_demo and o.status <> 'deleted'
  )
  select jsonb_build_object(
    'mrrCents', (select coalesce(sum(mrr), 0) from paying),
    'payingCoaches', (select count(*) from paying where kind = 'coach' and mrr is not null),
    'payingSelf', (select count(*) from paying where kind = 'personal' and mrr is not null),
    'newCoaches7', (select count(*) from public.organizations o where not o.is_demo and o.kind = 'coach' and o.created_at > now() - interval '7 days'),
    'newSelf7', (select count(*) from public.organizations o where not o.is_demo and o.kind = 'personal' and o.created_at > now() - interval '7 days'),
    'newPaying7', (select count(*) from (
        select i.organization_id from public.billing_invoices i join public.organizations o on o.id = i.organization_id and not o.is_demo
        where i.status = 'paid' and i.amount_paid > 0 group by 1 having min(i.created_at) > now() - interval '7 days') x),
    'canceled7', (select count(*) from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo
        where s.canceled_at > now() - interval '7 days' and not s.manual_grant),
    'trialsEnding7', (select count(*) from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo
        where s.status = 'trialing' and s.trial_end between now() and now() + interval '7 days'),
    'paymentProblems', (select count(*) from public.subscriptions s join public.organizations o on o.id = s.organization_id and not o.is_demo
        where s.status in ('past_due', 'unpaid', 'incomplete')),
    'paid7Cents', (select coalesce(sum(i.amount_paid), 0) from public.billing_invoices i join public.organizations o on o.id = i.organization_id and not o.is_demo
        where i.status = 'paid' and i.created_at > now() - interval '7 days'),
    'paidThisYearCents', private.platform_paid_in_year(v_year),
    'smallBusiness', coalesce((select value from public.system_settings where key = 'tax.small_business'), '{}'::jsonb),
    'errors7', (select count(*) from public.error_events where created_at > now() - interval '7 days'),
    'openTickets', (select count(*) from public.support_tickets where status in ('open', 'in_progress'))
  ) into r;
  return r;
end $$;
revoke all on function public.admin_weekly_snapshot() from public, anon;
grant execute on function public.admin_weekly_snapshot() to authenticated, service_role;
