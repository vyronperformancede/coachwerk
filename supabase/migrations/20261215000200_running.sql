-- =====================================================================
-- Lauftraining: Laufpläne (5 km bis Marathon), Laufdetails und GPX-Strecken
-- Grundsätze:
--   * Läufe bleiben Zeilen in public.activities (Typ 'running'/'treadmill'); neue Spalten nur für Laufdetails.
--   * Ein Laufplan je Kunde; Einheiten werden im Code aus Vorlage + Wettkampftag + Trainingstagen berechnet.
--     Plan anlegen/ändern/löschen dürfen der Kunde selbst (z. B. Selbst-Tracker) und sein Coach.
--   * GPX-Strecken (vereinfacht, Start/Ziel standardmäßig um 200 m gekürzt) liegen in activity_tracks.
--     Nur der Kunde legt sie an; sichtbar wie Aktivitäten (Kunde, Coach, Team mit progress.view).
--   * Die GPX-Datei selbst wird nicht gespeichert, nur die Auswertung.
-- =====================================================================

create table public.running_plans (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  race text not null check (race in ('5k', '10k', 'half', 'marathon')),
  level text not null check (level in ('beginner', 'advanced')),
  race_date date not null,
  race_name text check (char_length(race_name) <= 80),
  days smallint[] not null check (
    cardinality(days) between 3 and 5 and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  long_day smallint not null check (long_day between 1 and 7),
  goal_time_s int check (goal_time_s between 600 and 36000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (long_day = any (days))
);
create unique index running_plans_client_key on public.running_plans (client_id);
create trigger running_plans_touch before update on public.running_plans for each row execute function private.touch_updated_at();
create trigger running_plans_client_org before insert on public.running_plans for each row execute function private.check_client_org();
create trigger running_plans_protect before update on public.running_plans for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_by', 'created_at');

alter table public.running_plans enable row level security;
create policy running_plans_select on public.running_plans for select to authenticated using (private.can_view_daily(client_id));
create policy running_plans_insert on public.running_plans for insert to authenticated with check (
  created_by = (select auth.uid()) and (private.is_own_client(client_id) or private.can_coach_client(client_id))
);
create policy running_plans_update on public.running_plans for update to authenticated
  using (private.is_own_client(client_id) or private.can_coach_client(client_id))
  with check (private.is_own_client(client_id) or private.can_coach_client(client_id));
create policy running_plans_delete on public.running_plans for delete to authenticated
  using (private.is_own_client(client_id) or private.can_coach_client(client_id));

-- ---------------------------------------------------------------------
-- Laufdetails an Aktivitäten
-- ---------------------------------------------------------------------
alter table public.activities
  add column duration_s int check (duration_s between 1 and 86400),
  add column run_kind text check (run_kind in ('easy', 'long', 'tempo', 'interval', 'recovery', 'race', 'other')),
  add column elevation_gain_m int check (elevation_gain_m between 0 and 20000),
  add column max_heart_rate smallint check (max_heart_rate between 30 and 250),
  add column best_efforts jsonb check (best_efforts is null or (jsonb_typeof(best_efforts) = 'object' and pg_column_size(best_efforts) < 2000)),
  add column source text not null default 'manual' check (source in ('manual', 'gpx')),
  add column running_plan_id uuid references public.running_plans (id) on delete set null,
  add column plan_session text check (plan_session ~ '^[0-9]{1,2}-[0-9]$');
create index activities_running_plan_idx on public.activities (running_plan_id) where running_plan_id is not null;

-- Rollen-Schutz wie bisher, ergänzt um die Laufdetails (nur der Kunde erfasst sie).
-- Das Lösen der Plan-Verknüpfung (Plan gelöscht → running_plan_id null) ist für alle erlaubt.
create or replace function private.activity_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare is_client boolean := private.is_own_client(new.client_id);
begin
  if coalesce((select auth.role()), '') = 'service_role' then return new; end if;
  if new.running_plan_id is not null and (tg_op = 'INSERT' or new.running_plan_id is distinct from old.running_plan_id)
     and not exists (select 1 from public.running_plans p where p.id = new.running_plan_id and p.client_id = new.client_id) then
    raise exception 'plan_client_mismatch' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if is_client and (new.status = 'planned' or new.planned_by is not null or new.coach_note is not null
                      or new.target_duration_min is not null or new.target_distance_km is not null) then
      raise exception 'planning_staff_only' using errcode = '42501';
    end if;
    if not is_client and new.status <> 'planned' then
      raise exception 'logging_client_only' using errcode = '42501';
    end if;
    if not is_client and (new.duration_s is not null or new.run_kind is not null or new.elevation_gain_m is not null
       or new.max_heart_rate is not null or new.best_efforts is not null or new.source <> 'manual'
       or new.running_plan_id is not null or new.plan_session is not null) then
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
       or new.status is distinct from old.status
       or new.duration_s is distinct from old.duration_s or new.run_kind is distinct from old.run_kind
       or new.elevation_gain_m is distinct from old.elevation_gain_m or new.max_heart_rate is distinct from old.max_heart_rate
       or new.best_efforts is distinct from old.best_efforts or new.source is distinct from old.source
       or new.plan_session is distinct from old.plan_session
       or (new.running_plan_id is distinct from old.running_plan_id and new.running_plan_id is not null) then
      raise exception 'logging_client_only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- GPX-Strecken
-- ---------------------------------------------------------------------
create table public.activity_tracks (
  activity_id uuid primary key references public.activities (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  -- [[lat, lng], …] mit 5 Nachkommastellen, vereinfacht
  track jsonb not null check (jsonb_typeof(track) = 'array' and jsonb_array_length(track) between 2 and 3000 and pg_column_size(track) < 300000),
  -- Höhenprofil [[km, m], …]
  profile jsonb check (profile is null or (jsonb_typeof(profile) = 'array' and jsonb_array_length(profile) <= 300)),
  -- Kilometer-Splits [{d, s, e}, …]
  splits jsonb check (splits is null or (jsonb_typeof(splits) = 'array' and jsonb_array_length(splits) <= 200)),
  privacy_trim_m smallint not null default 200 check (privacy_trim_m between 0 and 1000),
  created_at timestamptz not null default now()
);
create index activity_tracks_client_idx on public.activity_tracks (client_id);

create or replace function private.activity_track_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.activities a where a.id = new.activity_id and a.client_id = new.client_id
                 and a.organization_id = new.organization_id and a.activity_type in ('running', 'treadmill', 'walking', 'cycling', 'other')) then
    raise exception 'activity_client_mismatch' using errcode = '23514';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger activity_tracks_consistency before insert on public.activity_tracks for each row execute function private.activity_track_consistency();

alter table public.activity_tracks enable row level security;
create policy activity_tracks_select on public.activity_tracks for select to authenticated using (private.can_view_daily(client_id));
create policy activity_tracks_insert on public.activity_tracks for insert to authenticated with check (private.is_own_client(client_id));
create policy activity_tracks_delete on public.activity_tracks for delete to authenticated using (private.is_own_client(client_id));

grant execute on all functions in schema private to authenticated;
