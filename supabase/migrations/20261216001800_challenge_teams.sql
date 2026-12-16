-- =====================================================================
-- Team-Challenges: Teams, neue Kennzahlen (Kilometer, Laufkilometer, aktive Tage, Serie),
-- Datenschutz-Opt-out für die Rangliste und Team-Rangliste.
-- Grundsatz bleibt: nur Aktivitätskennzahlen, keine Gesundheitsdaten für andere Teilnehmende.
-- =====================================================================

alter table public.challenges drop constraint challenges_metric_check;
alter table public.challenges add constraint challenges_metric_check check (metric in (
  'workouts', 'activity_minutes', 'steps', 'habit_checks', 'checkins', 'custom',
  'distance_km', 'running_km', 'active_days', 'streak_days'
));

-- Teams: aus = Einzelwertung; choose = Teilnehmende wählen ihr Team; coach = Team teilt zu
alter table public.challenges
  add column team_mode text not null default 'off' check (team_mode in ('off', 'choose', 'coach')),
  add column team_scoring text not null default 'avg' check (team_scoring in ('sum', 'avg'));

create table public.challenge_teams (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default 'gold' check (color in ('gold', 'blue', 'green', 'red', 'purple', 'orange', 'teal', 'pink')),
  created_at timestamptz not null default now(),
  unique (challenge_id, name)
);
create index challenge_teams_challenge_idx on public.challenge_teams (challenge_id);

create or replace function private.challenge_team_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.challenges where id = new.challenge_id;
  if v_org is null then raise exception 'unknown_challenge' using errcode = '22023'; end if;
  new.organization_id := v_org;
  if tg_op = 'UPDATE' and new.challenge_id <> old.challenge_id then raise exception 'immutable' using errcode = '42501'; end if;
  return new;
end $$;
create trigger challenge_teams_guard before insert or update on public.challenge_teams for each row execute function private.challenge_team_guard();

-- Höchstens 12 Teams pro Challenge (AFTER, damit auch Mehrfach-Inserts in einer Anweisung zählen)
create or replace function private.challenge_team_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.challenge_teams t where t.challenge_id = new.challenge_id) > 12 then
    raise exception 'too_many_teams' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger challenge_teams_limit after insert on public.challenge_teams for each row execute function private.challenge_team_limit();

alter table public.challenge_teams enable row level security;
create policy challenge_teams_select on public.challenge_teams for select to authenticated using (private.can_see_challenge(challenge_id));
create policy challenge_teams_write on public.challenge_teams for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

-- Teilnahme: Team und Opt-out „in der Rangliste für andere ausblenden“
alter table public.challenge_participants
  add column team_id uuid references public.challenge_teams (id) on delete set null,
  add column hidden boolean not null default false;
create index challenge_participants_team_idx on public.challenge_participants (team_id) where team_id is not null;

-- Team darf (nur) die Teamzuordnung ändern, z. B. bei „Team teilt zu“ oder zum Ausgleichen
create policy challenge_participants_staff_team on public.challenge_participants for update to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

create or replace function private.challenge_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.challenges; v_own boolean;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null then raise exception 'unknown_challenge' using errcode = '22023'; end if;
  new.organization_id := c.organization_id;
  if not exists (select 1 from public.clients x where x.id = new.client_id and x.organization_id = c.organization_id) then raise exception 'client_org_mismatch' using errcode = '23514'; end if;
  if c.status <> 'active' and tg_op = 'INSERT' then raise exception 'challenge_not_active' using errcode = 'P0001'; end if;
  if c.group_id is not null and not exists (select 1 from public.client_group_members m where m.group_id = c.group_id and m.client_id = new.client_id) then
    raise exception 'not_in_group' using errcode = '42501';
  end if;
  if tg_table_name = 'challenge_entries' then
    if c.metric <> 'custom' then raise exception 'manual_entries_only_custom' using errcode = 'P0001'; end if;
    if new.entry_date < c.starts_on or new.entry_date > c.ends_on then raise exception 'outside_period' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = new.client_id) then raise exception 'not_participant' using errcode = '42501'; end if;
    return new;
  end if;

  -- challenge_participants
  if tg_op = 'UPDATE' and (new.challenge_id <> old.challenge_id or new.client_id <> old.client_id) then
    raise exception 'immutable' using errcode = '42501';
  end if;
  if new.team_id is not null then
    if c.team_mode = 'off' then new.team_id := null;
    elsif not exists (select 1 from public.challenge_teams t where t.id = new.team_id and t.challenge_id = c.id) then
      raise exception 'team_mismatch' using errcode = '23514';
    end if;
  end if;
  v_own := private.is_own_client(new.client_id);
  if v_own then
    -- Bei „Team teilt zu“ wählt der Kunde sein Team nicht selbst
    if c.team_mode = 'coach' and new.team_id is distinct from (case when tg_op = 'UPDATE' then old.team_id else null end) then
      raise exception 'team_by_coach' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' and auth.role() = 'authenticated' then
    -- Team (nicht der Kunde) darf nur die Teamzuordnung ändern
    if (new.alias, new.show_name, new.hidden, new.joined_at) is distinct from (old.alias, old.show_name, old.hidden, old.joined_at) then
      raise exception 'only_team_assignment' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Neue Kennzahlen
create or replace function private.challenge_active_dates(p_client uuid, p_from date, p_to date, p_tz text)
returns table (d date) language sql stable security definer set search_path = '' as $$
  select (s.finished_at at time zone p_tz)::date from public.workout_sessions s
    where s.client_id = p_client and s.status = 'completed' and (s.finished_at at time zone p_tz)::date between p_from and p_to
  union
  select a.performed_on from public.activities a
    where a.client_id = p_client and a.status = 'completed' and a.performed_on between p_from and p_to;
$$;

create or replace function private.challenge_value(p_challenge uuid, p_client uuid)
returns table (val numeric) language sql stable security definer set search_path = '' as $$
  with c as (select * from public.challenges where id = p_challenge),
  tz as (select private.org_tz(c.organization_id) as z, c.* from c)
  select case tz.metric
    when 'workouts' then (select count(*)::numeric from public.workout_sessions s where s.client_id = p_client and s.status = 'completed'
                          and (s.finished_at at time zone tz.z)::date between tz.starts_on and tz.ends_on)
    when 'activity_minutes' then (select coalesce(sum(a.duration_min), 0) from public.activities a where a.client_id = p_client and a.status = 'completed'
                          and a.performed_on between tz.starts_on and tz.ends_on)
    when 'steps' then (select coalesce(sum(m.value), 0) from public.body_measurements m where m.client_id = p_client and m.metric_key = 'steps'
                          and m.measured_on between tz.starts_on and tz.ends_on)
    when 'habit_checks' then (select count(*)::numeric from public.habit_logs h where h.client_id = p_client and (h.value is null or h.value > 0)
                          and h.log_date between tz.starts_on and tz.ends_on)
    when 'checkins' then (select count(*)::numeric from public.checkins k where k.client_id = p_client and k.submitted_at is not null
                          and k.due_date between tz.starts_on and tz.ends_on)
    when 'distance_km' then (select coalesce(sum(a.distance_km), 0) from public.activities a where a.client_id = p_client and a.status = 'completed'
                          and a.performed_on between tz.starts_on and tz.ends_on)
    when 'running_km' then (select coalesce(sum(a.distance_km), 0) from public.activities a where a.client_id = p_client and a.status = 'completed'
                          and a.activity_type in ('running', 'treadmill') and a.performed_on between tz.starts_on and tz.ends_on)
    when 'active_days' then (select count(*)::numeric from private.challenge_active_dates(p_client, tz.starts_on, tz.ends_on, tz.z))
    when 'streak_days' then (
      -- längste Serie aufeinanderfolgender aktiver Tage im Zeitraum (Training oder Aktivität)
      select coalesce(max(n), 0)::numeric from (
        select count(*) as n from (
          select x.d, x.d - (row_number() over (order by x.d))::int as grp from private.challenge_active_dates(p_client, tz.starts_on, tz.ends_on, tz.z) x
        ) g group by g.grp
      ) s)
    else (select coalesce(sum(e.value), 0) from public.challenge_entries e where e.challenge_id = tz.id and e.client_id = p_client)
  end from tz;
$$;

-- Einzel-Rangliste: neu mit Team und Opt-out.
-- Ausgeblendete Teilnehmende erscheinen für andere Kunden nicht; die Plätze werden ohne sie gezählt.
drop function public.challenge_leaderboard(uuid);
create function public.challenge_leaderboard(p_challenge uuid)
returns table (rank int, label text, value numeric, is_me boolean, client_id uuid, team_id uuid, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
declare c public.challenges; v_staff boolean; v_me uuid;
begin
  select * into c from public.challenges where id = p_challenge;
  if c.id is null or not private.can_see_challenge(p_challenge) then return; end if;
  v_staff := private.is_org_staff(c.organization_id);
  v_me := private.my_client_id(c.organization_id);
  if not v_staff and (c.leaderboard = 'off' or not exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me)) then
    return query
      select null::int, null::text, coalesce((select v.val from private.challenge_value(c.id, v_me) v), 0), true, null::uuid, p.team_id, p.hidden
      from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me;
    return;
  end if;
  return query
  with vals as (
    select p.client_id as cid, p.alias, p.show_name, p.team_id as tid, p.hidden as hid,
      coalesce((select v.val from private.challenge_value(c.id, p.client_id) v), 0) as val
    from public.challenge_participants p
    where p.challenge_id = c.id and (v_staff or not p.hidden or p.client_id = v_me)
  ), ranked as (
    select vals.*, (rank() over (order by vals.val desc))::int as rk, row_number() over (order by vals.val desc, vals.cid) as rn from vals
  )
  select r.rk,
    case when v_staff then r.alias
         when r.cid = v_me then r.alias
         when c.leaderboard = 'names' and r.show_name then r.alias
         else null end,
    r.val, r.cid = v_me,
    case when v_staff then r.cid else null end,
    r.tid, r.hid
  from ranked r order by r.rk, r.rn;
end $$;
revoke all on function public.challenge_leaderboard(uuid) from public, anon;
grant execute on function public.challenge_leaderboard(uuid) to authenticated;

-- Team-Rangliste: Summe oder Durchschnitt pro Team (Durchschnitt ist fair bei ungleich großen Teams)
create or replace function public.challenge_team_board(p_challenge uuid)
returns table (rank int, team_id uuid, name text, color text, members int, value numeric, is_mine boolean)
language plpgsql stable security definer set search_path = '' as $$
declare c public.challenges; v_staff boolean; v_me uuid; v_my_team uuid;
begin
  select * into c from public.challenges where id = p_challenge;
  if c.id is null or c.team_mode = 'off' or not private.can_see_challenge(p_challenge) then return; end if;
  v_staff := private.is_org_staff(c.organization_id);
  v_me := private.my_client_id(c.organization_id);
  select p.team_id into v_my_team from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me;
  if not v_staff and (c.leaderboard = 'off' or not exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me)) then
    return;
  end if;
  return query
  with vals as (
    select p.team_id as tid, coalesce((select v.val from private.challenge_value(c.id, p.client_id) v), 0) as val
    from public.challenge_participants p where p.challenge_id = c.id and p.team_id is not null
  ), agg as (
    select t.id as tid, t.name as tname, t.color as tcolor, count(v.tid)::int as n,
      case when count(v.tid) = 0 then 0::numeric
           when c.team_scoring = 'sum' then coalesce(sum(v.val), 0)
           else round(coalesce(avg(v.val), 0), 1) end as score
    from public.challenge_teams t left join vals v on v.tid = t.id
    where t.challenge_id = c.id
    group by t.id, t.name, t.color
  )
  select (rank() over (order by a.score desc))::int, a.tid, a.tname, a.tcolor, a.n, a.score, a.tid = v_my_team
  from agg a order by a.score desc, a.tname;
end $$;
revoke all on function public.challenge_team_board(uuid) from public, anon;
grant execute on function public.challenge_team_board(uuid) to authenticated;

grant execute on all functions in schema private to authenticated;
