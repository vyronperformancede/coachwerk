-- Jahresrückblick („Dein Jahr mit A-I-1“): Kennzahlen eines Kalenderjahres für eine teilbare Karte.
--  * Werte werden ausschließlich in der Datenbank aus den eigenen Protokollen berechnet.
--  * Nur die Person selbst ruft ihren Rückblick ab (Teilen ist ihre Entscheidung).
--  * Keine Körpergewichts- oder Gesundheitswerte (Labor, Zyklus, Körperfett, Fotos).
--  * Tage werden in der Zeitzone der Organisation gezählt.

create or replace function public.year_in_review(p_client uuid, p_year int)
returns table (metric text, value numeric, label text)
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text; v_from date; v_to date;
begin
  if not private.is_own_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_year is null or p_year < 2020 or p_year > 2100 then
    raise exception 'invalid_year' using errcode = '22023';
  end if;
  select coalesce(o.timezone, 'Europe/Berlin') into v_tz
  from public.clients c join public.organizations o on o.id = c.organization_id where c.id = p_client;
  v_from := make_date(p_year, 1, 1);
  v_to := make_date(p_year, 12, 31);

  return query
  with sessions as (
    select s.id, (s.finished_at at time zone v_tz)::date as d,
           greatest(extract(epoch from (s.finished_at - s.started_at)) - s.paused_seconds, 0) as secs
    from public.workout_sessions s
    where s.client_id = p_client and s.status = 'completed' and s.finished_at is not null
      and s.finished_at >= (v_from - 1)::timestamptz and s.finished_at < (v_to + 2)::timestamptz
  ),
  year_sessions as (
    select * from sessions where d between v_from and v_to
  ),
  work_sets as (
    select ws.exercise_name, ws.weight_kg, ws.reps
    from public.workout_sets ws join year_sessions ys on ys.id = ws.session_id
    where ws.client_id = p_client and ws.completed and ws.set_type <> 'warmup'
  ),
  weeks as (
    select distinct date_trunc('week', d)::date as w from year_sessions
  ),
  week_islands as (
    select count(*) as n from (
      select w, w - (row_number() over (order by w) * 7)::int as grp from weeks
    ) x group by grp
  ),
  acts as (
    select a.performed_on as d, a.distance_km from public.activities a
    where a.client_id = p_client and a.status = 'completed' and a.performed_on between v_from and v_to
  ),
  habit_done as (
    select hl.log_date as d from public.habit_logs hl join public.habits h on h.id = hl.habit_id
    where hl.client_id = p_client and hl.log_date between v_from and v_to
      and case when h.kind = 'check' then hl.value > 0 else hl.value >= coalesce(h.target_value, 0) end
  ),
  log_days as (
    select distinct l.log_date as d from public.nutrition_logs l
    where l.client_id = p_client and l.log_date between v_from and v_to
  ),
  active_days as (
    select d from year_sessions union select d from acts union select d from habit_done union select d from log_days
  ),
  top_ex as (
    select exercise_name, count(*) as n from work_sets group by exercise_name order by count(*) desc, exercise_name limit 1
  )
  select 'workouts'::text, (select count(*) from year_sessions)::numeric, null::text
  union all select 'training_hours', round(coalesce((select sum(secs) from year_sessions), 0) / 3600.0)::numeric, null
  union all select 'volume_kg', round(coalesce((select sum(weight_kg * reps) from work_sets where weight_kg > 0 and reps > 0), 0))::numeric, null
  union all select 'records', (
    select count(distinct pr.exercise_id) from public.personal_records pr
    where pr.client_id = p_client and (pr.achieved_at at time zone v_tz)::date between v_from and v_to
  )::numeric, null
  union all select 'week_streak', coalesce((select max(n) from week_islands), 0)::numeric, null
  union all select 'active_days', (select count(*) from active_days)::numeric, null
  union all select 'habit_checks', (select count(*) from habit_done)::numeric, null
  union all select 'activities', (select count(*) from acts)::numeric, null
  union all select 'activity_km', round(coalesce((select sum(distance_km) from acts), 0))::numeric, null
  union all select 'nutrition_days', (select count(*) from log_days)::numeric, null
  union all select 'checkins', (
    select count(*) from public.checkins ch
    where ch.client_id = p_client and ch.status <> 'open' and ch.submitted_at is not null
      and (ch.submitted_at at time zone v_tz)::date between v_from and v_to
  )::numeric, null
  union all select 'badges', (
    select count(*) from public.client_achievements ca
    where ca.client_id = p_client and (ca.unlocked_at at time zone v_tz)::date between v_from and v_to
  )::numeric, null
  union all select 'top_exercise', coalesce((select n from top_ex), 0)::numeric, (select exercise_name from top_ex);
end $$;
revoke all on function public.year_in_review(uuid, int) from public, anon;
grant execute on function public.year_in_review(uuid, int) to authenticated;
