-- Gewohnheiten (Habits) und Cardio-/Aktivitätstracking.
-- Grundsatz: unterstützend, keine Bestrafung oder beschämenden Hinweise; Streaks nur optional.

-- Team darf Kunden coachen, wenn Kundenzugriff + mindestens ein Coaching-Recht vorliegt
create or replace function private.can_coach_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_staff_client_perm(p_client, 'training.manage')
      or private.can_staff_client_perm(p_client, 'nutrition.manage')
      or private.can_staff_client_perm(p_client, 'checkins.manage');
$$;

-- ---------------------------------------------------------------------
-- Gewohnheiten
-- ---------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 1000),
  kind text not null default 'check' check (kind in ('check', 'count')),
  target_value numeric(10, 2) check (target_value is null or target_value > 0),
  unit text check (char_length(unit) <= 20),
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly')),
  -- daily: Wochentage 0=Mo … 6=So (leer = jeden Tag); weekly: Zielanzahl pro Woche
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  times_per_week smallint check (times_per_week between 1 and 7),
  start_date date not null,
  end_date date,
  streaks_enabled boolean not null default false,
  paused_at timestamptz,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'check' or target_value is not null),
  check (frequency = 'daily' or times_per_week is not null),
  check (end_date is null or end_date >= start_date)
);
create index habits_client_idx on public.habits (client_id) where archived_at is null;
create trigger habits_touch before update on public.habits for each row execute function private.touch_updated_at();
create trigger habits_client_org before insert on public.habits for each row execute function private.check_client_org();
create trigger habits_protect before update on public.habits for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_by', 'created_at');

create table public.habit_logs (
  habit_id uuid not null references public.habits (id) on delete cascade,
  log_date date not null,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  value numeric(10, 2) not null default 1 check (value >= 0 and value < 1000000),
  note text check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (habit_id, log_date)
);
create index habit_logs_client_date_idx on public.habit_logs (client_id, log_date);
create trigger habit_logs_touch before update on public.habit_logs for each row execute function private.touch_updated_at();

create or replace function private.habit_log_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.habits h where h.id = new.habit_id and h.client_id = new.client_id and h.organization_id = new.organization_id) then
    raise exception 'habit_client_mismatch' using errcode = '23514';
  end if;
  if new.log_date > private.org_today(new.organization_id) + 1 then
    raise exception 'log_in_future' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger habit_logs_consistency before insert or update on public.habit_logs for each row execute function private.habit_log_consistency();

create table public.habit_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index habit_comments_habit_idx on public.habit_comments (habit_id, created_at desc);
create or replace function private.habit_comment_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.habits h where h.id = new.habit_id and h.client_id = new.client_id and h.organization_id = new.organization_id) then
    raise exception 'habit_client_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger habit_comments_consistency before insert on public.habit_comments for each row execute function private.habit_comment_consistency();

-- ---------------------------------------------------------------------
-- Aktivitäten (Cardio)
-- ---------------------------------------------------------------------
create table public.activities (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  activity_type text not null check (activity_type in ('running', 'cycling', 'elliptical', 'treadmill', 'stairmaster', 'walking', 'rowing', 'swimming', 'other')),
  custom_type text check (char_length(custom_type) <= 60),
  status text not null default 'completed' check (status in ('planned', 'completed', 'skipped')),
  -- Planung (nur Team)
  planned_date date,
  target_duration_min numeric(6, 1) check (target_duration_min > 0 and target_duration_min <= 1440),
  target_distance_km numeric(7, 2) check (target_distance_km > 0 and target_distance_km <= 1000),
  coach_note text check (char_length(coach_note) <= 1000),
  planned_by uuid references auth.users (id) on delete set null,
  -- Durchführung (Kunde)
  performed_on date,
  duration_min numeric(6, 1) check (duration_min > 0 and duration_min <= 1440),
  distance_km numeric(7, 2) check (distance_km >= 0 and distance_km <= 1000),
  avg_heart_rate smallint check (avg_heart_rate between 30 and 250),
  rpe smallint check (rpe between 1 and 10),
  steps int check (steps between 0 and 200000),
  notes text check (char_length(notes) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'planned' or planned_date is not null),
  check (status <> 'completed' or (performed_on is not null and duration_min is not null))
);
create index activities_client_idx on public.activities (client_id, coalesce(performed_on, planned_date) desc);
create trigger activities_touch before update on public.activities for each row execute function private.touch_updated_at();
create trigger activities_client_org before insert on public.activities for each row execute function private.check_client_org();
create trigger activities_protect before update on public.activities for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_by', 'created_at');

-- Kunde darf Planungsfelder nicht ändern; Team darf Durchführungsdaten des Kunden nicht verändern
create or replace function private.activity_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare is_client boolean := private.is_own_client(new.client_id);
begin
  if coalesce((select auth.role()), '') = 'service_role' then return new; end if;
  if tg_op = 'INSERT' then
    if is_client and (new.status = 'planned' or new.planned_by is not null or new.coach_note is not null
                      or new.target_duration_min is not null or new.target_distance_km is not null) then
      raise exception 'planning_staff_only' using errcode = '42501';
    end if;
    if not is_client and new.status <> 'planned' then
      raise exception 'logging_client_only' using errcode = '42501';
    end if;
    return new;
  end if;
  if is_client then
    if new.planned_date is distinct from old.planned_date or new.target_duration_min is distinct from old.target_duration_min
       or new.target_distance_km is distinct from old.target_distance_km or new.coach_note is distinct from old.coach_note
       or new.planned_by is distinct from old.planned_by or new.activity_type is distinct from old.activity_type and old.status = 'planned' then
      raise exception 'planning_staff_only' using errcode = '42501';
    end if;
  else
    if new.performed_on is distinct from old.performed_on or new.duration_min is distinct from old.duration_min
       or new.distance_km is distinct from old.distance_km or new.avg_heart_rate is distinct from old.avg_heart_rate
       or new.rpe is distinct from old.rpe or new.steps is distinct from old.steps or new.notes is distinct from old.notes
       or new.status is distinct from old.status then
      raise exception 'logging_client_only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger activities_guard before insert or update on public.activities for each row execute function private.activity_guard();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.habit_comments enable row level security;
alter table public.activities enable row level security;

create or replace function private.can_view_daily(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_own_client(p_client) or private.can_coach_client(p_client) or private.can_staff_client_perm(p_client, 'progress.view');
$$;

create policy habits_select on public.habits for select to authenticated using (private.can_view_daily(client_id));
create policy habits_write on public.habits for all to authenticated
  using (private.can_coach_client(client_id)) with check (private.can_coach_client(client_id));

-- Kunde protokolliert nur eigene, aktive Gewohnheiten
create policy habit_logs_select on public.habit_logs for select to authenticated using (private.can_view_daily(client_id));
create policy habit_logs_write on public.habit_logs for all to authenticated
  using (private.is_own_client(client_id))
  with check (private.is_own_client(client_id)
    and exists (select 1 from public.habits h where h.id = habit_id and h.paused_at is null and h.archived_at is null));

create policy habit_comments_select on public.habit_comments for select to authenticated using (private.can_view_daily(client_id));
create policy habit_comments_insert on public.habit_comments for insert to authenticated with check (
  author_id = (select auth.uid()) and private.can_coach_client(client_id)
);
create policy habit_comments_delete on public.habit_comments for delete to authenticated using (author_id = (select auth.uid()));

create policy activities_select on public.activities for select to authenticated using (private.can_view_daily(client_id));
create policy activities_insert on public.activities for insert to authenticated with check (
  created_by = (select auth.uid()) and (private.is_own_client(client_id) or private.can_coach_client(client_id))
);
create policy activities_update on public.activities for update to authenticated
  using (private.is_own_client(client_id) or private.can_coach_client(client_id))
  with check (private.is_own_client(client_id) or private.can_coach_client(client_id));
create policy activities_delete on public.activities for delete to authenticated using (
  (private.is_own_client(client_id) and planned_by is null) or (private.can_coach_client(client_id) and status = 'planned')
);

grant execute on all functions in schema private to authenticated;
