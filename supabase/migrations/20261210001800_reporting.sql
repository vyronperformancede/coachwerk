-- Phase 24: Statistiken und Reporting
-- Statusverlauf der Kunden (für Kündigungsquote/Kundenbindung), Organisationsbericht und Kundenbericht als RPCs.
-- Berichte aggregieren nur Daten, die der Aufrufer ohnehin sehen darf (zugewiesene Kunden bzw. alle mit clients.view_all).

create table public.client_status_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  from_status public.client_status,
  to_status public.client_status not null,
  changed_at timestamptz not null default now()
);
create index client_status_events_org_idx on public.client_status_events (organization_id, changed_at);
create index client_status_events_client_idx on public.client_status_events (client_id, changed_at desc);
alter table public.client_status_events enable row level security;
create policy client_status_events_select on public.client_status_events for select to authenticated
  using (private.can_staff_access_client(client_id));

create or replace function private.log_client_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.client_status_events (organization_id, client_id, from_status, to_status)
    values (new.organization_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status);
  end if;
  return null;
end $$;
create trigger clients_status_log after insert or update of status on public.clients
  for each row execute function private.log_client_status();

-- Bestehende Kunden: ein Ereignis mit dem aktuellen Status zum Anlagezeitpunkt
insert into public.client_status_events (organization_id, client_id, from_status, to_status, changed_at)
select organization_id, id, null, status, created_at from public.clients;

create or replace function private.org_tz(p_org uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select timezone from public.organizations where id = p_org), 'Europe/Berlin');
$$;

-- ---------------------------------------------------------------------
-- Organisationsbericht
-- ---------------------------------------------------------------------
create or replace function public.org_report(p_org uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := private.org_tz(p_org);
  v_start timestamptz;
  v_end timestamptz;
  v_all boolean;
  v_pay boolean;
  v_team boolean;
  v_today date;
  r jsonb;
begin
  if not private.has_permission(p_org, 'reports.view') then raise exception 'forbidden' using errcode = '42501'; end if;
  if not private.org_has_feature(p_org, 'analytics') then raise exception 'plan_feature_analytics' using errcode = '54000'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'invalid_range' using errcode = '22023'; end if;
  v_start := p_from::timestamp at time zone v_tz;
  v_end := (p_to + 1)::timestamp at time zone v_tz;
  v_today := (now() at time zone v_tz)::date;
  v_all := private.has_permission(p_org, 'clients.view_all');
  v_pay := private.has_permission(p_org, 'payments.view');
  v_team := v_all and private.has_permission(p_org, 'team.view');

  with scope as (
    select c.id, c.status, c.created_at, c.coaching_start, c.coaching_end
    from public.clients c
    where c.organization_id = p_org and (v_all or private.can_staff_access_client(c.id))
  ),
  st_start as (
    select distinct on (e.client_id) e.client_id, e.to_status
    from public.client_status_events e join scope s on s.id = e.client_id
    where e.changed_at < v_start order by e.client_id, e.changed_at desc, e.id desc
  ),
  st_end as (
    select distinct on (e.client_id) e.client_id, e.to_status
    from public.client_status_events e join scope s on s.id = e.client_id
    where e.changed_at < v_end order by e.client_id, e.changed_at desc, e.id desc
  ),
  active_start as (select client_id from st_start where to_status in ('active', 'paused', 'onboarding')),
  ev as (
    select e.* from public.client_status_events e join scope s on s.id = e.client_id
    where e.changed_at >= v_start and e.changed_at < v_end
  ),
  months as (
    select generate_series(date_trunc('month', p_from::timestamp), date_trunc('month', p_to::timestamp), interval '1 month')::date as m
  ),
  pays as (
    select p.* from public.coaching_payments p join scope s on s.id = p.client_id
    where v_pay and p.paid_at >= v_start and p.paid_at < v_end and p.status in ('paid', 'partially_refunded', 'refunded')
  ),
  ci as (
    select ch.* from public.checkins ch join scope s on s.id = ch.client_id
    where ch.due_date between p_from and least(p_to, v_today)
  ),
  ws as (
    select w.* from public.workout_sessions w join scope s on s.id = w.client_id
    where w.status = 'completed' and w.finished_at >= v_start and w.finished_at < v_end
  ),
  tk as (
    select t.* from public.tasks t join scope s on s.id = t.client_id
    where t.audience = 'client' and t.due_at >= v_start and t.due_at < v_end and t.status <> 'cancelled'
  ),
  ap as (
    select a.* from public.appointments a
    where a.organization_id = p_org and a.starts_at >= v_start and a.starts_at < v_end
      and (v_all or a.host_user_id = (select auth.uid()) or (a.client_id is not null and exists (select 1 from scope s where s.id = a.client_id)))
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'scope', case when v_all then 'all' else 'assigned' end,
    'clients', jsonb_build_object(
      'total', (select count(*) from scope where status not in ('prospect', 'archived')),
      'active', (select count(*) from scope where status = 'active'),
      'paused', (select count(*) from scope where status = 'paused'),
      'onboarding', (select count(*) from scope where status in ('invited', 'onboarding')),
      'activeAtStart', (select count(*) from active_start),
      'activeAtEnd', (select count(*) from st_end where to_status in ('active', 'paused', 'onboarding')),
      'new', (select count(*) from scope where created_at >= v_start and created_at < v_end and status <> 'prospect'),
      'cancelled', (select count(distinct client_id) from ev where to_status = 'cancelled'),
      'completed', (select count(distinct client_id) from ev where to_status = 'completed'),
      'churnRate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where exists (select 1 from ev where ev.client_id = a.client_id and ev.to_status = 'cancelled')) / count(*), 1) end from active_start a),
      'retentionRate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where e.to_status in ('active', 'paused', 'onboarding')) / count(*), 1) end
                        from active_start a left join st_end e on e.client_id = a.client_id),
      'avgDurationMonths', (select round(avg((coalesce(least(coaching_end, v_today), v_today) - coaching_start) / 30.44)::numeric, 1)
                            from scope where coaching_start is not null and coaching_start <= v_today and status in ('active', 'paused', 'completed', 'cancelled'))
    ),
    'contracts', jsonb_build_object(
      'avgTermMonths', (select round(avg((coalesce(k.cancel_effective_date, k.end_date, v_today) - k.start_date) / 30.44)::numeric, 1)
                        from public.coaching_contracts k join scope s on s.id = k.client_id
                        where k.status in ('active', 'cancelled', 'ended') and k.start_date <= v_today),
      'ending', (select count(*) from public.coaching_contracts k join scope s on s.id = k.client_id
                 where k.status in ('active', 'cancelled') and coalesce(k.cancel_effective_date, k.end_date) between p_from and p_to)
    ),
    'revenue', case when v_pay then jsonb_build_object(
      'totalCents', (select coalesce(sum(amount_cents - refunded_cents), 0) from pays),
      'payingClients', (select count(distinct client_id) from pays),
      'avgPerClientCents', (select case when count(distinct client_id) = 0 then null else round(sum(amount_cents - refunded_cents)::numeric / count(distinct client_id)) end from pays),
      'openCents', (select coalesce(sum(p.amount_cents), 0) from public.coaching_payments p join scope s on s.id = p.client_id where p.status in ('open', 'failed')),
      'currency', coalesce((select currency from pays limit 1), 'EUR')
    ) end,
    'checkins', jsonb_build_object(
      'due', (select count(*) from ci),
      'submitted', (select count(*) from ci where status <> 'open'),
      'overdue', (select count(*) from ci where status = 'open' and due_date < v_today),
      'rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where status <> 'open') / count(*), 1) end from ci)
    ),
    'training', jsonb_build_object(
      'sessions', (select count(*) from ws),
      'activeClients', (select count(*) from scope where status = 'active'),
      'trainingClients', (select count(distinct ws.client_id) from ws join scope s on s.id = ws.client_id where s.status = 'active'),
      'participationRate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where exists (select 1 from ws where ws.client_id = s.id)) / count(*), 1) end from scope s where s.status = 'active'),
      'sessionsPerClientWeek', (select case when count(*) = 0 then null else round((select count(*) from ws)::numeric / count(*) / greatest(1, (p_to - p_from + 1) / 7.0), 2) end from scope where status = 'active')
    ),
    'tasks', jsonb_build_object(
      'total', (select count(*) from tk),
      'done', (select count(*) from tk where status = 'done'),
      'rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'done') / count(*), 1) end from tk)
    ),
    'appointments', jsonb_build_object(
      'scheduled', (select count(*) from ap where status = 'scheduled'),
      'completed', (select count(*) from ap where status = 'completed'),
      'cancelled', (select count(*) from ap where status = 'cancelled'),
      'noShow', (select count(*) from ap where status = 'no_show')
    ),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object(
      'month', to_char(m.m, 'YYYY-MM'),
      'new', (select count(*) from scope s where s.status <> 'prospect' and s.created_at >= (m.m::timestamp at time zone v_tz) and s.created_at < ((m.m + interval '1 month')::timestamp at time zone v_tz)),
      'cancelled', (select count(distinct e.client_id) from public.client_status_events e join scope s on s.id = e.client_id where e.to_status = 'cancelled' and e.changed_at >= (m.m::timestamp at time zone v_tz) and e.changed_at < ((m.m + interval '1 month')::timestamp at time zone v_tz)),
      'active', (select count(*) from (
          select distinct on (e.client_id) e.to_status from public.client_status_events e join scope s on s.id = e.client_id
          where e.changed_at < least(v_end, (m.m + interval '1 month')::timestamp at time zone v_tz) order by e.client_id, e.changed_at desc, e.id desc
        ) x where x.to_status in ('active', 'paused', 'onboarding')),
      'revenueCents', case when v_pay then (select coalesce(sum(amount_cents - refunded_cents), 0) from pays where paid_at >= (m.m::timestamp at time zone v_tz) and paid_at < ((m.m + interval '1 month')::timestamp at time zone v_tz)) end
    ) order by m.m), '[]'::jsonb) from months m),
    'staff', case when v_team then (select coalesce(jsonb_agg(jsonb_build_object(
      'name', coalesce(nullif(p.full_name, ''), '—'),
      'role', m.role,
      'clients', (select count(*) from public.coach_client_assignments a join public.clients c on c.id = a.client_id where a.member_id = m.id and c.status in ('active', 'paused', 'onboarding')),
      'checkinsReviewed', (select count(*) from public.checkins ch where ch.organization_id = p_org and ch.reviewed_by = m.user_id and ch.reviewed_at >= v_start and ch.reviewed_at < v_end),
      'appointmentsHeld', (select count(*) from public.appointments a where a.organization_id = p_org and a.host_user_id = m.user_id and a.status = 'completed' and a.starts_at >= v_start and a.starts_at < v_end),
      'tasksDone', (select count(*) from public.tasks t where t.organization_id = p_org and t.assignee_user_id = m.user_id and t.status = 'done' and t.completed_at >= v_start and t.completed_at < v_end),
      'messagesSent', (select count(*) from public.messages ms where ms.organization_id = p_org and ms.sender_id = m.user_id and ms.kind <> 'system' and ms.created_at >= v_start and ms.created_at < v_end)
    ) order by p.full_name), '[]'::jsonb)
      from public.organization_members m left join public.profiles p on p.id = m.user_id
      where m.organization_id = p_org and m.status = 'active' and m.role not in ('client', 'prospect')) end
  ) into r;
  return r;
end $$;
revoke all on function public.org_report(uuid, date, date) from public, anon;
grant execute on function public.org_report(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- Kundenbericht (Team mit progress.view für zugewiesene Kunden oder der Kunde selbst)
-- ---------------------------------------------------------------------
create or replace function public.client_report(p_client uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_org uuid;
  v_tz text;
  v_start timestamptz;
  v_end timestamptz;
  v_weeks numeric;
  r jsonb;
begin
  select organization_id into v_org from public.clients where id = p_client;
  if v_org is null or not (private.is_own_client(p_client) or private.can_staff_client_perm(p_client, 'progress.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then raise exception 'invalid_range' using errcode = '22023'; end if;
  v_tz := private.org_tz(v_org);
  v_start := p_from::timestamp at time zone v_tz;
  v_end := (p_to + 1)::timestamp at time zone v_tz;
  v_weeks := greatest(1, (p_to - p_from + 1) / 7.0);

  with ws as (
    select * from public.workout_sessions where client_id = p_client and status = 'completed' and finished_at >= v_start and finished_at < v_end
  ),
  sets as (
    select s.*, coalesce(e.primary_muscle::text, 'other') as muscle
    from public.workout_sets s join ws on ws.id = s.session_id
    left join public.exercises e on e.id = s.exercise_id
    where s.completed and s.set_type <> 'warmup'
  ),
  weight as (
    select measured_on, value from public.body_measurements where client_id = p_client and metric_key = 'weight' and measured_on between p_from and p_to
  ),
  hab as (
    select h.id, h.title, h.kind, h.target_value, h.frequency, h.weekdays, h.times_per_week, h.start_date, h.end_date
    from public.habits h where h.client_id = p_client and h.archived_at is null and h.start_date <= p_to and (h.end_date is null or h.end_date >= p_from)
  ),
  nl as (
    select log_date, sum(kcal) kcal, sum(protein_g) protein from public.nutrition_logs where client_id = p_client and log_date between p_from and p_to group by log_date
  ),
  act as (
    select * from public.activities where client_id = p_client and status = 'completed' and performed_on between p_from and p_to
  ),
  ci as (
    select * from public.checkins where client_id = p_client and due_date between p_from and p_to
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'training', jsonb_build_object(
      'sessions', (select count(*) from ws),
      'perWeek', round((select count(*) from ws) / v_weeks, 2),
      'minutes', (select coalesce(round(sum(greatest(0, extract(epoch from (finished_at - started_at)) - paused_seconds)) / 60), 0) from ws),
      'sets', (select count(*) from sets),
      'reps', (select coalesce(sum(reps), 0) from sets),
      'volumeKg', (select coalesce(round(sum(coalesce(weight_kg, 0) * coalesce(reps, 0))), 0) from sets),
      'avgRpe', (select round(avg(perceived_exertion), 1) from ws),
      'byMuscle', (select coalesce(jsonb_agg(x order by x->>'muscle'), '[]'::jsonb) from (
          select jsonb_build_object('muscle', muscle, 'sets', count(*), 'volumeKg', round(sum(coalesce(weight_kg, 0) * coalesce(reps, 0)))) x
          from sets group by muscle) q),
      'topExercises', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select jsonb_build_object('name', exercise_name, 'sets', count(*), 'volumeKg', round(sum(coalesce(weight_kg, 0) * coalesce(reps, 0))), 'maxKg', max(weight_kg)) x
          from sets group by exercise_name order by sum(coalesce(weight_kg, 0) * coalesce(reps, 0)) desc, count(*) desc limit 8) q),
      'records', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select jsonb_build_object('name', coalesce(e.name_de, '—'), 'nameEn', e.name_en, 'kind', pr.kind, 'value', pr.value, 'achievedAt', pr.achieved_at) x
          from public.personal_records pr left join public.exercises e on e.id = pr.exercise_id
          where pr.client_id = p_client and pr.achieved_at >= v_start and pr.achieved_at < v_end and pr.kind in ('e1rm', 'max_weight')
          order by pr.achieved_at desc limit 20) q)
    ),
    'weight', jsonb_build_object(
      'first', (select value from weight order by measured_on asc limit 1),
      'last', (select value from weight order by measured_on desc limit 1),
      'count', (select count(*) from weight)
    ),
    'checkins', jsonb_build_object(
      'due', (select count(*) from ci where due_date <= (now() at time zone v_tz)::date),
      'submitted', (select count(*) from ci where status <> 'open'),
      'list', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'dueDate', due_date, 'status', status) order by due_date desc), '[]'::jsonb) from ci)
    ),
    'habits', (select coalesce(jsonb_agg(jsonb_build_object(
        'title', h.title,
        'logged', (select count(*) from public.habit_logs l where l.habit_id = h.id and l.log_date between greatest(p_from, h.start_date) and least(p_to, coalesce(h.end_date, p_to))
                   and (h.kind = 'check' or l.value >= h.target_value)),
        'expected', case when h.frequency = 'weekly'
          then ceil(((least(p_to, coalesce(h.end_date, p_to)) - greatest(p_from, h.start_date) + 1) / 7.0) * h.times_per_week)
          else (select count(*) from generate_series(greatest(p_from, h.start_date), least(p_to, coalesce(h.end_date, p_to)), interval '1 day') d
                where cardinality(h.weekdays) = 0 or (extract(isodow from d)::smallint - 1) = any (h.weekdays)) end
      ) order by h.title), '[]'::jsonb) from hab h),
    'nutrition', jsonb_build_object(
      'daysLogged', (select count(*) from nl),
      'avgKcal', (select round(avg(kcal)) from nl where kcal is not null),
      'avgProteinG', (select round(avg(protein), 1) from nl where protein is not null),
      'waterDays', (select count(*) from public.water_logs w where w.client_id = p_client and w.log_date between p_from and p_to and w.ml > 0)
    ),
    'activities', jsonb_build_object(
      'count', (select count(*) from act),
      'minutes', (select coalesce(round(sum(duration_min)), 0) from act),
      'distanceKm', (select coalesce(round(sum(distance_km), 1), 0) from act),
      'byType', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
          select jsonb_build_object('type', activity_type, 'count', count(*), 'minutes', round(sum(duration_min))) x from act group by activity_type order by count(*) desc) q)
    )
  ) into r;
  return r;
end $$;
revoke all on function public.client_report(uuid, date, date) from public, anon;
grant execute on function public.client_report(uuid, date, date) to authenticated;

grant execute on all functions in schema private to authenticated;
