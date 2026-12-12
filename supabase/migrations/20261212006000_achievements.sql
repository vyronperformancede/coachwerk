-- Erfolge und Abzeichen für Kunden und Selbst-Tracker
--  * Katalog der Abzeichen (global, je Kennzahl mehrere Stufen)
--  * Freigeschaltete Abzeichen je Kunde (bleiben dauerhaft, werden nie wieder entzogen)
--  * Kennzahlen werden ausschließlich in der Datenbank aus den eigenen Protokollen berechnet,
--    damit sich niemand Abzeichen „selbst eintragen“ kann.
-- Grundsatz (wie bei Gewohnheiten): motivierend, nichts wird entzogen, keine Ranglisten,
-- keine Körpergewichts- oder Gesundheitswerte als Abzeichen.

create table public.achievement_definitions (
  key text primary key check (key ~ '^[a-z_]+:[0-9]+$'),
  metric text not null check (metric in (
    'workouts', 'workout_week_streak', 'record_exercises', 'volume_kg',
    'habit_checks', 'activities', 'activity_km', 'checkins', 'nutrition_days', 'nutrition_streak'
  )),
  threshold numeric(12, 1) not null check (threshold > 0),
  tier smallint not null check (tier between 1 and 7),
  sort_order int not null,
  unique (metric, threshold)
);
comment on table public.achievement_definitions is 'Katalog der Abzeichen; Texte über Übersetzungsschlüssel achievements.metrics.<metric>';

insert into public.achievement_definitions (key, metric, threshold, tier, sort_order)
select m.metric || ':' || t.threshold::bigint, m.metric, t.threshold, t.tier, m.ord * 100 + t.tier
from (values
  ('workouts', 1, array[1, 10, 25, 50, 100, 250, 500]),
  ('workout_week_streak', 2, array[2, 4, 8, 12, 26, 52]),
  ('record_exercises', 3, array[1, 5, 10, 25, 50]),
  ('volume_kg', 4, array[10000, 50000, 100000, 500000, 1000000]),
  ('habit_checks', 5, array[1, 25, 100, 365, 1000]),
  ('activities', 6, array[1, 10, 25, 50, 100]),
  ('activity_km', 7, array[10, 42, 100, 250, 500, 1000]),
  ('checkins', 8, array[1, 4, 12, 26, 52]),
  ('nutrition_days', 9, array[1, 7, 30, 100, 365]),
  ('nutrition_streak', 10, array[3, 7, 14, 30, 60, 100])
) as m(metric, ord, thresholds)
cross join lateral unnest(m.thresholds) with ordinality as t(threshold, tier);

alter table public.achievement_definitions enable row level security;
create policy achievement_definitions_read on public.achievement_definitions for select to authenticated using (true);
grant select on public.achievement_definitions to authenticated;

create table public.client_achievements (
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  achievement_key text not null references public.achievement_definitions (key) on delete cascade,
  unlocked_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (client_id, achievement_key)
);
create index client_achievements_org_idx on public.client_achievements (organization_id);
alter table public.client_achievements enable row level security;
-- Lesen: der Kunde selbst und Teammitglieder mit Zugriff auf den Kunden.
-- Schreiben nur über die Funktionen unten (keine direkten Schreibrechte).
create policy client_achievements_read on public.client_achievements for select to authenticated
  using (private.can_access_client(client_id));
grant select on public.client_achievements to authenticated;

-- ---------------------------------------------------------------------
-- Kennzahlen eines Kunden (nur intern; Aufruf über die öffentlichen Funktionen)
-- ---------------------------------------------------------------------
create or replace function private.achievement_metrics(p_client uuid)
returns table (metric text, value numeric)
language sql stable security definer set search_path = '' as $$
  with c as (
    select cl.id, coalesce(o.timezone, 'Europe/Berlin') as tz
    from public.clients cl join public.organizations o on o.id = cl.organization_id
    where cl.id = p_client
  ),
  sessions as (
    select (s.finished_at at time zone c.tz)::date as d
    from public.workout_sessions s, c
    where s.client_id = c.id and s.status = 'completed' and s.finished_at is not null
  ),
  weeks as (
    select distinct date_trunc('week', d)::date as w from sessions
  ),
  week_islands as (
    select count(*) as n from (
      select w, w - (row_number() over (order by w) * 7)::int as grp from weeks
    ) x group by grp
  ),
  log_days as (
    select distinct l.log_date as d from public.nutrition_logs l where l.client_id = p_client
  ),
  day_islands as (
    select count(*) as n from (
      select d, d - row_number() over (order by d)::int as grp from log_days
    ) x group by grp
  )
  select 'workouts', (select count(*) from sessions)::numeric
  union all select 'workout_week_streak', coalesce((select max(n) from week_islands), 0)::numeric
  union all select 'record_exercises', (select count(distinct pr.exercise_id) from public.personal_records pr where pr.client_id = p_client)::numeric
  union all select 'volume_kg', coalesce((
    select sum(ws.weight_kg * ws.reps) from public.workout_sets ws
    join public.workout_sessions s on s.id = ws.session_id and s.status = 'completed'
    where ws.client_id = p_client and ws.completed and ws.set_type <> 'warmup' and ws.weight_kg > 0 and ws.reps > 0
  ), 0)::numeric
  union all select 'habit_checks', (
    select count(*) from public.habit_logs hl join public.habits h on h.id = hl.habit_id
    where hl.client_id = p_client
      and case when h.kind = 'check' then hl.value > 0 else hl.value >= coalesce(h.target_value, 0) end
  )::numeric
  union all select 'activities', (select count(*) from public.activities a where a.client_id = p_client and a.status = 'completed')::numeric
  union all select 'activity_km', coalesce((select sum(a.distance_km) from public.activities a where a.client_id = p_client and a.status = 'completed'), 0)::numeric
  union all select 'checkins', (select count(*) from public.checkins ch where ch.client_id = p_client and ch.status <> 'open' and ch.submitted_at is not null)::numeric
  union all select 'nutrition_days', (select count(*) from log_days)::numeric
  union all select 'nutrition_streak', coalesce((select max(n) from day_islands), 0)::numeric;
$$;
revoke all on function private.achievement_metrics(uuid) from public, anon, authenticated;

-- Kennzahlen für die Fortschrittsanzeige (nächste Stufe); Kunde selbst oder Team mit Zugriff
create or replace function public.achievement_progress(p_client uuid)
returns table (metric text, value numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select m.metric, m.value from private.achievement_metrics(p_client) m;
end $$;
revoke all on function public.achievement_progress(uuid) from public, anon;
grant execute on function public.achievement_progress(uuid) to authenticated;

-- Neue Abzeichen freischalten; gibt die Anzahl neu freigeschalteter zurück.
-- Der Kunde erhält bei neuen Abzeichen eine einzige In-App-Benachrichtigung (ohne Werte).
create or replace function public.sync_achievements(p_client uuid)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_user uuid; v_new int; v_total int;
begin
  if not private.can_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select organization_id, user_id into v_org, v_user from public.clients where id = p_client;
  with ins as (
    insert into public.client_achievements (client_id, organization_id, achievement_key)
    select p_client, v_org, d.key
    from public.achievement_definitions d
    join private.achievement_metrics(p_client) m on m.metric = d.metric and m.value >= d.threshold
    on conflict (client_id, achievement_key) do nothing
    returning 1
  )
  select count(*) into v_new from ins;
  if v_new > 0 and v_user is not null then
    select count(*) into v_total from public.client_achievements where client_id = p_client;
    perform private.notify(v_user, v_org, 'training', 'achievements.unlocked',
      jsonb_build_object('count', v_new), '/kunde/erfolge', 'achievements:' || p_client::text || ':' || v_total::text);
  end if;
  return v_new;
end $$;
revoke all on function public.sync_achievements(uuid) from public, anon;
grant execute on function public.sync_achievements(uuid) to authenticated;

-- Kunde markiert seine neuen Abzeichen als gesehen (nur eigene)
create or replace function public.mark_achievements_seen(p_client uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.client_achievements set seen_at = now() where client_id = p_client and seen_at is null;
end $$;
revoke all on function public.mark_achievements_seen(uuid) from public, anon;
grant execute on function public.mark_achievements_seen(uuid) to authenticated;
