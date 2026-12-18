-- Betriebswerkzeuge für den Plattformbetreiber (Paket 6a):
-- * Systemwächter: Störungen erkennen, Super-Admins per E-Mail warnen, Verlauf für die öffentliche Statusseite
-- * Datenschutz-Fristen: Erinnerung 7 und 2 Tage vor Ablauf der Monatsfrist und bei Überschreitung
-- * Steuer-Export: bezahlte Plattform-Rechnungen eines Monats oder Jahres
-- * Coach-Gesundheit: Kennzahlen je Coach-Organisation (Bewertung im Code)
-- * Funktions-Pfade: welche Bereiche in den ersten 14 Tagen genutzt wurden und wie viele davon heute zahlen
-- Demo-Organisationen sind überall ausgenommen.

-- ---------------------------------------------------------------------
-- Systemwächter
-- ---------------------------------------------------------------------
create table public.system_incidents (
  id uuid primary key default gen_random_uuid(),
  check_key text not null check (check_key in ('database', 'auth', 'jobs', 'emails', 'automations', 'errors')),
  severity text not null check (severity in ('degraded', 'down')),
  -- Öffentlich auf /status sichtbar (nur Datenbank und Anmeldung, ohne Details)
  is_public boolean not null default false,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  -- Nur Zahlen (z. B. Anzahl Fehler), keine Inhalte
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object')
);
create unique index system_incidents_open_idx on public.system_incidents (check_key) where resolved_at is null;
create index system_incidents_started_idx on public.system_incidents (started_at desc);
alter table public.system_incidents enable row level security;
revoke all on public.system_incidents from anon, authenticated;
grant select on public.system_incidents to authenticated;
create policy system_incidents_admin_read on public.system_incidents for select to authenticated using (private.is_super_admin());

-- Kennzahlen für den Systemwächter (nur Systemjob)
create or replace function public.system_watch_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.role()) <> 'service_role' and not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'lastJobAt', (select value ->> 'at' from public.system_settings where key = 'jobs.last_run'),
    'emailsFailed1h', (select count(*) from public.email_outbox where status = 'failed' and created_at > now() - interval '1 hour'),
    'emailsStuck', (select count(*) from public.email_outbox where status = 'pending' and created_at < now() - interval '2 hours'),
    'automationsFailed1h', (select count(*) from public.automation_runs where status = 'failed' and coalesce(finished_at, created_at) > now() - interval '1 hour'),
    'errors1h', (select count(*) from public.error_events where created_at > now() - interval '1 hour')
  );
end $$;
revoke all on function public.system_watch_metrics() from public, anon;
grant execute on function public.system_watch_metrics() to authenticated, service_role;

-- Öffentlicher Verlauf (nur öffentliche Störungen, ohne Details)
create or replace function public.public_status_history(p_days int default 90)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'component', i.check_key, 'severity', i.severity, 'startedAt', i.started_at, 'resolvedAt', i.resolved_at
  ) order by i.started_at desc), '[]'::jsonb)
  from (
    select * from public.system_incidents
    where is_public and started_at > now() - make_interval(days => least(greatest(coalesce(p_days, 90), 1), 90))
    order by started_at desc limit 200
  ) i
$$;
revoke all on function public.public_status_history(int) from public;
grant execute on function public.public_status_history(int) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Datenschutz-Fristen (Art. 12 Abs. 3 DSGVO: ein Monat)
-- ---------------------------------------------------------------------
create table public.privacy_deadline_notices (
  request_id uuid not null references public.privacy_requests (id) on delete cascade,
  stage text not null check (stage in ('7d', '2d', 'overdue')),
  created_at timestamptz not null default now(),
  primary key (request_id, stage)
);
alter table public.privacy_deadline_notices enable row level security;
revoke all on public.privacy_deadline_notices from anon, authenticated;

-- Fällige Erinnerungen vormerken und zurückgeben (nur Systemjob). Je Anfrage und Stufe genau einmal.
-- Empfänger: Plattform-Anfragen -> alle Super-Admins; Anfragen an eine Organisation -> deren Inhaber.
create or replace function public.claim_privacy_deadline_notices()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
begin
  if (select auth.role()) <> 'service_role' then raise exception 'forbidden' using errcode = '42501'; end if;
  with due as (
    select p.id, p.kind, p.organization_id, p.created_at + interval '1 month' as deadline,
      case
        when now() > p.created_at + interval '1 month' then 'overdue'
        when now() > p.created_at + interval '1 month' - interval '2 days' then '2d'
        when now() > p.created_at + interval '1 month' - interval '7 days' then '7d'
      end as stage
    from public.privacy_requests p
    left join public.organizations o on o.id = p.organization_id
    where p.status in ('open', 'in_progress')
      and p.created_at > now() - interval '6 months'
      and (o.id is null or (not o.is_demo and o.status <> 'deleted'))
  ),
  fresh as (
    insert into public.privacy_deadline_notices (request_id, stage)
    select d.id, d.stage from due d where d.stage is not null
    on conflict do nothing
    returning request_id, stage
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'requestId', d.id, 'kind', d.kind, 'stage', f.stage, 'deadline', d.deadline, 'organizationId', d.organization_id,
    'recipients', case when d.organization_id is null
      then (select coalesce(jsonb_agg(a.user_id), '[]'::jsonb) from public.platform_admins a)
      else (select coalesce(jsonb_agg(o.created_by), '[]'::jsonb) from public.organizations o where o.id = d.organization_id and o.created_by is not null)
    end
  )), '[]'::jsonb) into r
  from fresh f join due d on d.id = f.request_id;
  return r;
end $$;
revoke all on function public.claim_privacy_deadline_notices() from public, anon, authenticated;
grant execute on function public.claim_privacy_deadline_notices() to service_role;

-- ---------------------------------------------------------------------
-- Steuer-Export: bezahlte Rechnungen (deutsche Zeit) eines Monats (YYYY-MM) oder Jahres (YYYY)
-- ---------------------------------------------------------------------
create or replace function public.admin_tax_export(p_period text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamp;
  v_to timestamp;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_period ~ '^\d{4}-(0[1-9]|1[0-2])$' then
    v_from := to_timestamp(p_period || '-01', 'YYYY-MM-DD')::timestamp;
    v_to := v_from + interval '1 month';
  elsif p_period ~ '^\d{4}$' then
    v_from := to_timestamp(p_period || '-01-01', 'YYYY-MM-DD')::timestamp;
    v_to := v_from + interval '1 year';
  else
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x."paidAt", x.number)
    from (
      select (i.created_at at time zone 'Europe/Berlin') as "paidAt", i.number, i.stripe_invoice_id as "stripeId",
        o.name as customer, o.kind, i.amount_paid as "amountCents", upper(i.currency) as currency,
        (i.period_start at time zone 'Europe/Berlin')::date as "periodStart", (i.period_end at time zone 'Europe/Berlin')::date as "periodEnd"
      from public.billing_invoices i
      join public.organizations o on o.id = i.organization_id and not o.is_demo
      where i.status = 'paid' and i.amount_paid > 0
        and (i.created_at at time zone 'Europe/Berlin') >= v_from and (i.created_at at time zone 'Europe/Berlin') < v_to
      limit 5000
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_tax_export(text) from public, anon;
grant execute on function public.admin_tax_export(text) to authenticated;

-- ---------------------------------------------------------------------
-- Coach-Gesundheit: Rohwerte je aktiver Coach-Organisation
-- ---------------------------------------------------------------------
create or replace function public.admin_coach_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select o.id, o.name, o.created_at as "createdAt", p.key as plan, s.status as "subscriptionStatus",
        (select max(u.last_sign_in_at) from public.organization_members m join auth.users u on u.id = m.user_id
          where m.organization_id = o.id and m.role in ('owner', 'coach', 'assistant_coach', 'nutrition_coach')) as "lastSignInAt",
        (select count(*) from public.clients c where c.organization_id = o.id and c.status = 'active') as "activeClients",
        (select count(*) from public.clients c where c.organization_id = o.id and c.created_at > now() - interval '30 days') as "newClients30",
        (select count(*) from public.clients c where c.organization_id = o.id and c.status in ('cancelled', 'archived', 'completed')
          and c.updated_at > now() - interval '30 days') as "lostClients30",
        (select count(*) from public.checkins k where k.organization_id = o.id and k.status = 'submitted'
          and k.submitted_at < now() - interval '3 days') as "staleReviews",
        (select count(*) from public.conversations cv
          where cv.organization_id = o.id and cv.kind = 'direct' and cv.archived_at is null
            and cv.last_message_at < now() - interval '48 hours' and cv.last_message_at > now() - interval '30 days'
            and exists (select 1 from public.clients c where c.id = cv.client_id and c.status = 'active'
              and c.user_id = (select m.sender_id from public.messages m where m.conversation_id = cv.id and m.deleted_at is null
                               order by m.created_at desc limit 1))) as "unanswered",
        (select count(*) from public.workout_sessions w where w.organization_id = o.id and w.created_at > now() - interval '14 days') as "clientSessions14"
      from public.organizations o
      left join public.subscriptions s on s.organization_id = o.id
      left join public.subscription_plans p on p.id = s.plan_id
      where o.kind = 'coach' and not o.is_demo and o.status = 'active'
      limit 1000
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_coach_health() from public, anon;
grant execute on function public.admin_coach_health() to authenticated;

-- ---------------------------------------------------------------------
-- Funktions-Pfade: Nutzung in den ersten 14 Tagen und heutiger Zahlstatus
-- ---------------------------------------------------------------------
create or replace function public.admin_feature_paths(p_days int default 365, p_kind text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 30 and 730 then raise exception 'invalid_days' using errcode = '22023'; end if;
  if p_kind is not null and p_kind not in ('coach', 'personal') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  return (
    with orgs as (
      select o.id, o.kind, o.created_at,
        (private.org_mrr_cents(o.id) is not null) as paying,
        exists (select 1 from public.billing_invoices i where i.organization_id = o.id and i.status = 'paid' and i.amount_paid > 0) as paid
      from public.organizations o
      where not o.is_demo and o.status <> 'deleted' and o.created_by is not null
        and o.created_at > now() - make_interval(days => p_days)
        and o.created_at < now() - interval '14 days'
        and (p_kind is null or o.kind = p_kind)
    ),
    ev as (
      select 'training' m, w.organization_id o, w.created_at t from public.workout_sessions w
      union all select 'nutrition', organization_id, created_at from public.nutrition_logs
      union all select 'checkins', organization_id, submitted_at from public.checkins where submitted_at is not null
      union all select 'messages', organization_id, created_at from public.messages
      union all select 'progressPhotos', organization_id, created_at from public.progress_photos
      union all select 'measurements', organization_id, created_at from public.body_measurements
      union all select 'appointments', organization_id, created_at from public.appointments
      union all select 'community', organization_id, created_at from public.community_posts
      union all select 'challenges', organization_id, created_at from public.challenge_entries
      union all select 'mealPhotos', organization_id, created_at from public.meal_photos
      union all select 'running', organization_id, created_at from public.activity_tracks
      union all select 'circuits', organization_id, created_at from public.client_circuits
      union all select 'shopping', organization_id, created_at from public.client_shopping_lists
      union all select 'fasting', organization_id, created_at from public.fasting_sessions
      union all select 'recovery', organization_id, created_at from public.recovery_logs
      union all select 'dailyCheck', organization_id, created_at from public.daily_checks
      union all select 'leads', organization_id, created_at from public.leads
      union all select 'reports', organization_id, created_at from public.client_reports
      union all select 'automations', organization_id, created_at from public.automation_runs
      union all select 'contracts', organization_id, created_at from public.coaching_contracts
    ),
    early as (
      select distinct ev.m, orgs.id, orgs.paying, orgs.paid
      from ev join orgs on orgs.id = ev.o and ev.t < orgs.created_at + interval '14 days'
    )
    select jsonb_build_object(
      'total', (select count(*) from orgs),
      'paying', (select count(*) from orgs where paying),
      'paid', (select count(*) from orgs where paid),
      'modules', coalesce((select jsonb_agg(jsonb_build_object('module', m, 'orgs', n, 'paying', np, 'paid', npd) order by n desc)
        from (select m, count(*) n, count(*) filter (where paying) np, count(*) filter (where paid) npd from early group by m) x), '[]'::jsonb)
    )
  );
end $$;
revoke all on function public.admin_feature_paths(int, text) from public, anon;
grant execute on function public.admin_feature_paths(int, text) to authenticated;

-- ---------------------------------------------------------------------
-- Tarif-Ansicht einer Organisation: nur Tarif und Freischaltungen, keine Inhalte
-- ---------------------------------------------------------------------
create or replace function public.admin_org_view(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', o.id, 'name', o.name, 'kind', o.kind, 'status', o.status,
    'plan', p.name, 'subscriptionStatus', s.status,
    'features', coalesce(private.org_entitlements(o.id) -> 'features', '[]'::jsonb)
  ) into r
  from public.organizations o
  left join public.subscriptions s on s.organization_id = o.id
  left join public.subscription_plans p on p.id = s.plan_id
  where o.id = p_org;
  return r;
end $$;
revoke all on function public.admin_org_view(uuid) from public, anon;
grant execute on function public.admin_org_view(uuid) to authenticated;
