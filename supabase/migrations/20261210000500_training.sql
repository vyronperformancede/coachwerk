-- =====================================================================
-- Training: Übungsdatenbank, Trainingspläne (versioniert), Zuweisungen,
-- Workout-Sessions, Sätze, persönliche Rekorde.
-- Grundsatz: Vergangene Trainingsdaten referenzieren Snapshots und werden
-- durch Planänderungen nie überschrieben.
-- =====================================================================

create type public.muscle_group as enum (
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings',
  'glutes', 'calves', 'abs', 'full_body', 'mobility', 'cardio', 'rehab_general'
);
create type public.equipment_type as enum (
  'barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'trx', 'other'
);
create type public.exercise_measure as enum ('reps_weight', 'reps', 'time', 'distance', 'time_distance');
create type public.set_type as enum ('warmup', 'work', 'drop', 'cluster', 'rest_pause', 'amrap', 'backoff');

-- ---------------------------------------------------------------------
-- Übungen: organization_id NULL = globale Bibliothek (nur Plattform pflegt)
-- ---------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  slug text,
  name_de text not null check (char_length(name_de) between 2 and 120),
  name_en text check (char_length(name_en) <= 120),
  primary_muscle public.muscle_group not null,
  secondary_muscles public.muscle_group[] not null default '{}',
  equipment public.equipment_type not null,
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  measure public.exercise_measure not null default 'reps_weight',
  is_unilateral boolean not null default false,
  description text check (char_length(description) <= 4000),
  instructions text[] not null default '{}',
  common_mistakes text[] not null default '{}',
  tags text[] not null default '{}',
  source text not null default 'custom' check (source in ('library', 'custom')),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((organization_id is null) = (source = 'library'))
);
create unique index exercises_library_slug on public.exercises (slug) where organization_id is null;
create index exercises_org_idx on public.exercises (organization_id) where archived_at is null;
create index exercises_muscle_idx on public.exercises (primary_muscle, equipment);
create index exercises_name_idx on public.exercises using gin (to_tsvector('simple', coalesce(name_de, '') || ' ' || coalesce(name_en, '')));
create trigger exercises_touch before update on public.exercises for each row execute function private.touch_updated_at();
create trigger exercises_protect before update on public.exercises
  for each row execute function private.protect_columns('id', 'organization_id', 'source', 'created_by');

create table public.exercise_media (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('video_url', 'image', 'video')),
  url text check (url is null or url ~ '^https://'),
  storage_path text,
  title text check (char_length(title) <= 120),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (url is not null or storage_path is not null)
);
create index exercise_media_ex_idx on public.exercise_media (exercise_id);

create table public.exercise_alternatives (
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  alternative_id uuid not null references public.exercises (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  primary key (exercise_id, alternative_id),
  check (exercise_id <> alternative_id)
);

-- ---------------------------------------------------------------------
-- Programme & Versionen
-- ---------------------------------------------------------------------
create table public.workout_programs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 4000),
  goal text check (char_length(goal) <= 200),
  is_template boolean not null default false,
  -- Kundenspezifische Kopie (individuelle Abweichung) eines Programms
  client_id uuid references public.clients (id) on delete cascade,
  derived_from uuid references public.workout_programs (id) on delete set null,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_programs_org_idx on public.workout_programs (organization_id, is_template) where archived_at is null;
create index workout_programs_client_idx on public.workout_programs (client_id);
create trigger workout_programs_touch before update on public.workout_programs for each row execute function private.touch_updated_at();
create trigger workout_programs_protect before update on public.workout_programs
  for each row execute function private.protect_columns('id', 'organization_id', 'created_by');

create table public.workout_program_versions (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.workout_programs (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  version int not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  effective_from date,
  published_at timestamptz,
  change_note text check (char_length(change_note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (program_id, version)
);
create unique index wpv_one_draft on public.workout_program_versions (program_id) where status = 'draft';
create index wpv_program_idx on public.workout_program_versions (program_id, status, effective_from);

create table public.workout_weeks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.workout_program_versions (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  week_index int not null check (week_index >= 0),
  label text check (char_length(label) <= 80),
  phase text check (char_length(phase) <= 80),       -- z. B. Hypertrophie, Kraft (Meso-/Mikrozyklus)
  is_deload boolean not null default false,
  unique (version_id, week_index)
);

create table public.workout_days (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.workout_weeks (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  day_index int not null check (day_index between 0 and 6),  -- 0 = Montag
  name text check (char_length(name) <= 80),
  is_rest boolean not null default false,
  notes text check (char_length(notes) <= 2000),
  unique (week_id, day_index)
);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.workout_days (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  sort_order int not null,
  group_key text check (char_length(group_key) <= 8),  -- gleicher Key = Supersatz/Zirkel
  set_type public.set_type not null default 'work',
  warmup_sets smallint not null default 0 check (warmup_sets between 0 and 10),
  sets smallint not null default 3 check (sets between 1 and 20),
  reps_min smallint check (reps_min between 0 and 200),
  reps_max smallint check (reps_max between 0 and 200),
  weight_kg numeric(6,2) check (weight_kg >= 0),
  rest_seconds smallint check (rest_seconds between 0 and 1800),
  tempo text check (tempo ~ '^[0-9X]{4}$'),
  rpe numeric(3,1) check (rpe between 1 and 10),
  rir smallint check (rir between 0 and 10),
  duration_seconds int check (duration_seconds between 0 and 86400),
  distance_m int check (distance_m between 0 and 1000000),
  notes text check (char_length(notes) <= 1000),
  check (reps_min is null or reps_max is null or reps_max >= reps_min)
);
create index workout_exercises_day_idx on public.workout_exercises (day_id, sort_order);

-- ---------------------------------------------------------------------
-- Zuweisung an Kunden
-- ---------------------------------------------------------------------
create table public.program_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  program_id uuid not null references public.workout_programs (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  start_date date not null,
  end_date date,
  repeat boolean not null default false,  -- wiederkehrend: nach letzter Woche von vorn
  status text not null default 'active' check (status in ('scheduled', 'active', 'paused', 'completed', 'cancelled')),
  assigned_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index program_assignments_client_idx on public.program_assignments (client_id, status);
create trigger program_assignments_touch before update on public.program_assignments for each row execute function private.touch_updated_at();
create trigger program_assignments_protect before update on public.program_assignments
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'program_id');

-- ---------------------------------------------------------------------
-- Workout-Sessions & Sätze (Kunde erfasst, Snapshots der Plan-Daten)
-- ---------------------------------------------------------------------
create table public.workout_sessions (
  id uuid primary key,  -- clientseitig erzeugt (Offline-Sync, idempotent)
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  assignment_id uuid references public.program_assignments (id) on delete set null,
  workout_day_id uuid references public.workout_days (id) on delete set null,
  title text not null check (char_length(title) <= 120),
  status text not null default 'in_progress' check (status in ('in_progress', 'paused', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  paused_seconds int not null default 0 check (paused_seconds >= 0),
  perceived_exertion smallint check (perceived_exertion between 1 and 10),
  notes text check (char_length(notes) <= 4000),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index workout_sessions_client_idx on public.workout_sessions (client_id, started_at desc);
create index workout_sessions_org_idx on public.workout_sessions (organization_id, started_at desc);
create trigger workout_sessions_touch before update on public.workout_sessions for each row execute function private.touch_updated_at();
create trigger workout_sessions_protect before update on public.workout_sessions
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id');

create table public.workout_sets (
  id uuid primary key,  -- clientseitig erzeugt
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  exercise_name text not null check (char_length(exercise_name) <= 120),  -- Snapshot
  planned_exercise_id uuid references public.workout_exercises (id) on delete set null,
  exercise_order int not null default 0,
  set_index int not null check (set_index >= 0),
  set_type public.set_type not null default 'work',
  weight_kg numeric(6,2) check (weight_kg >= 0 and weight_kg < 2000),
  reps smallint check (reps between 0 and 500),
  rpe numeric(3,1) check (rpe between 1 and 10),
  rir smallint check (rir between 0 and 10),
  duration_seconds int check (duration_seconds between 0 and 86400),
  distance_m int check (distance_m between 0 and 1000000),
  completed boolean not null default false,
  completed_at timestamptz,
  notes text check (char_length(notes) <= 500),
  updated_at timestamptz not null default now()
);
create index workout_sets_session_idx on public.workout_sets (session_id, exercise_order, set_index);
create index workout_sets_client_ex_idx on public.workout_sets (client_id, exercise_id, completed_at desc);
create trigger workout_sets_touch before update on public.workout_sets for each row execute function private.touch_updated_at();
create trigger workout_sets_protect before update on public.workout_sets
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'session_id');

-- Konsistenz: Satz gehört zur Session desselben Kunden/derselben Org
create or replace function private.check_set_session()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.workout_sessions s where s.id = new.session_id and s.client_id = new.client_id and s.organization_id = new.organization_id) then
    raise exception 'set_session_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger workout_sets_consistency before insert on public.workout_sets for each row execute function private.check_set_session();

create or replace function private.check_session_client()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'session_client_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger workout_sessions_consistency before insert on public.workout_sessions for each row execute function private.check_session_client();

-- ---------------------------------------------------------------------
-- Persönliche Rekorde (per Trigger gepflegt)
-- Geschätztes 1RM nach Epley: e1RM = Gewicht × (1 + Wdh/30), nur für 1–12 Wdh.
-- ---------------------------------------------------------------------
create table public.personal_records (
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  kind text not null check (kind in ('e1rm', 'max_weight', 'max_reps', 'max_volume_set')),
  value numeric(10,2) not null,
  weight_kg numeric(6,2),
  reps smallint,
  set_id uuid references public.workout_sets (id) on delete set null,
  achieved_at timestamptz not null,
  primary key (client_id, exercise_id, kind)
);

create or replace function public.estimate_1rm(p_weight numeric, p_reps int)
returns numeric language sql immutable as $$
  select case when p_weight is null or p_reps is null or p_reps < 1 or p_reps > 12 then null
              when p_reps = 1 then p_weight
              else round(p_weight * (1 + p_reps / 30.0), 1) end;
$$;

create or replace function private.update_personal_records()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_e1rm numeric; v_at timestamptz;
begin
  if not new.completed or new.exercise_id is null or new.set_type = 'warmup' then return new; end if;
  v_at := coalesce(new.completed_at, now());
  v_e1rm := public.estimate_1rm(new.weight_kg, new.reps);

  if v_e1rm is not null then
    insert into public.personal_records as pr (client_id, organization_id, exercise_id, kind, value, weight_kg, reps, set_id, achieved_at)
    values (new.client_id, new.organization_id, new.exercise_id, 'e1rm', v_e1rm, new.weight_kg, new.reps, new.id, v_at)
    on conflict (client_id, exercise_id, kind) do update set value = excluded.value, weight_kg = excluded.weight_kg, reps = excluded.reps, set_id = excluded.set_id, achieved_at = excluded.achieved_at
    where excluded.value > pr.value;
  end if;
  if new.weight_kg is not null and new.weight_kg > 0 and coalesce(new.reps, 0) > 0 then
    insert into public.personal_records as pr (client_id, organization_id, exercise_id, kind, value, weight_kg, reps, set_id, achieved_at)
    values (new.client_id, new.organization_id, new.exercise_id, 'max_weight', new.weight_kg, new.weight_kg, new.reps, new.id, v_at)
    on conflict (client_id, exercise_id, kind) do update set value = excluded.value, weight_kg = excluded.weight_kg, reps = excluded.reps, set_id = excluded.set_id, achieved_at = excluded.achieved_at
    where excluded.value > pr.value;
    insert into public.personal_records as pr (client_id, organization_id, exercise_id, kind, value, weight_kg, reps, set_id, achieved_at)
    values (new.client_id, new.organization_id, new.exercise_id, 'max_volume_set', new.weight_kg * new.reps, new.weight_kg, new.reps, new.id, v_at)
    on conflict (client_id, exercise_id, kind) do update set value = excluded.value, weight_kg = excluded.weight_kg, reps = excluded.reps, set_id = excluded.set_id, achieved_at = excluded.achieved_at
    where excluded.value > pr.value;
  end if;
  if coalesce(new.reps, 0) > 0 then
    insert into public.personal_records as pr (client_id, organization_id, exercise_id, kind, value, weight_kg, reps, set_id, achieved_at)
    values (new.client_id, new.organization_id, new.exercise_id, 'max_reps', new.reps, new.weight_kg, new.reps, new.id, v_at)
    on conflict (client_id, exercise_id, kind) do update set value = excluded.value, weight_kg = excluded.weight_kg, reps = excluded.reps, set_id = excluded.set_id, achieved_at = excluded.achieved_at
    where excluded.value > pr.value;
  end if;
  return new;
end $$;
create trigger workout_sets_pr after insert or update of completed, weight_kg, reps on public.workout_sets
  for each row execute function private.update_personal_records();

-- ---------------------------------------------------------------------
-- RPCs: Versionierung des Programms
-- ---------------------------------------------------------------------

-- Programm inkl. erster Entwurfsversion anlegen
create or replace function public.create_workout_program(p_org uuid, p_name text, p_is_template boolean default false, p_description text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_program uuid; v_version uuid;
begin
  if not private.has_permission(p_org, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.workout_programs (organization_id, name, is_template, description, created_by)
  values (p_org, p_name, p_is_template, p_description, (select auth.uid())) returning id into v_program;
  insert into public.workout_program_versions (program_id, organization_id, version, created_by)
  values (v_program, p_org, 1, (select auth.uid())) returning id into v_version;
  insert into public.workout_weeks (version_id, organization_id, week_index, label) values (v_version, p_org, 0, null);
  return v_program;
end $$;

-- Struktur (Wochen/Tage/Übungen) einer Entwurfsversion vollständig ersetzen.
-- p_structure: [{label, phase, is_deload, days:[{day_index, name, is_rest, notes, exercises:[{exercise_id, …}]}]}]
create or replace function public.save_program_structure(p_version uuid, p_structure jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.workout_program_versions; w jsonb; d jsonb; e jsonb; v_week uuid; v_day uuid; wi int := 0; ei int;
begin
  select * into v from public.workout_program_versions where id = p_version for update;
  if not found or not private.has_permission(v.organization_id, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.status <> 'draft' then raise exception 'version_not_draft' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_structure) <> 'array' or jsonb_array_length(p_structure) > 52 then raise exception 'invalid_structure' using errcode = '22023'; end if;

  delete from public.workout_weeks where version_id = p_version;
  for w in select * from jsonb_array_elements(p_structure) loop
    insert into public.workout_weeks (version_id, organization_id, week_index, label, phase, is_deload)
    values (p_version, v.organization_id, wi, nullif(w ->> 'label', ''), nullif(w ->> 'phase', ''), coalesce((w ->> 'is_deload')::boolean, false))
    returning id into v_week;
    wi := wi + 1;
    for d in select * from jsonb_array_elements(coalesce(w -> 'days', '[]')) loop
      insert into public.workout_days (week_id, organization_id, day_index, name, is_rest, notes)
      values (v_week, v.organization_id, (d ->> 'day_index')::int, nullif(d ->> 'name', ''), coalesce((d ->> 'is_rest')::boolean, false), nullif(d ->> 'notes', ''))
      returning id into v_day;
      ei := 0;
      for e in select * from jsonb_array_elements(coalesce(d -> 'exercises', '[]')) loop
        -- Übung muss global oder aus derselben Organisation stammen
        if not exists (select 1 from public.exercises x where x.id = (e ->> 'exercise_id')::uuid and (x.organization_id is null or x.organization_id = v.organization_id)) then
          raise exception 'exercise_not_allowed' using errcode = '42501';
        end if;
        insert into public.workout_exercises (day_id, organization_id, exercise_id, sort_order, group_key, set_type, warmup_sets, sets,
          reps_min, reps_max, weight_kg, rest_seconds, tempo, rpe, rir, duration_seconds, distance_m, notes)
        values (v_day, v.organization_id, (e ->> 'exercise_id')::uuid, ei, nullif(e ->> 'group_key', ''),
          coalesce((e ->> 'set_type')::public.set_type, 'work'), coalesce((e ->> 'warmup_sets')::smallint, 0), coalesce((e ->> 'sets')::smallint, 3),
          (e ->> 'reps_min')::smallint, (e ->> 'reps_max')::smallint, (e ->> 'weight_kg')::numeric, (e ->> 'rest_seconds')::smallint,
          nullif(e ->> 'tempo', ''), (e ->> 'rpe')::numeric, (e ->> 'rir')::smallint, (e ->> 'duration_seconds')::int, (e ->> 'distance_m')::int,
          nullif(e ->> 'notes', ''));
        ei := ei + 1;
      end loop;
    end loop;
  end loop;
end $$;

-- Entwurf veröffentlichen (wirksam ab Datum). Ältere Versionen bleiben erhalten.
create or replace function public.publish_program_version(p_version uuid, p_effective_from date default current_date, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.workout_program_versions;
begin
  select * into v from public.workout_program_versions where id = p_version for update;
  if not found or not private.has_permission(v.organization_id, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.status <> 'draft' then raise exception 'version_not_draft' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.workout_exercises x join public.workout_days d on d.id = x.day_id join public.workout_weeks w on w.id = d.week_id where w.version_id = p_version) then
    raise exception 'version_empty' using errcode = 'P0001';
  end if;
  update public.workout_program_versions set status = 'published', effective_from = coalesce(p_effective_from, current_date),
    published_at = now(), change_note = p_note where id = p_version;
  perform private.write_audit(v.organization_id, 'program.published', 'workout_program', v.program_id::text, jsonb_build_object('version', v.version));
end $$;

-- Neuen Entwurf aus der neuesten Version erzeugen (tiefe Kopie)
create or replace function private.copy_version_structure(p_from uuid, p_to uuid, p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w record; d record; v_week uuid; v_day uuid;
begin
  for w in select * from public.workout_weeks where version_id = p_from order by week_index loop
    insert into public.workout_weeks (version_id, organization_id, week_index, label, phase, is_deload)
    values (p_to, p_org, w.week_index, w.label, w.phase, w.is_deload) returning id into v_week;
    for d in select * from public.workout_days where week_id = w.id order by day_index loop
      insert into public.workout_days (week_id, organization_id, day_index, name, is_rest, notes)
      values (v_week, p_org, d.day_index, d.name, d.is_rest, d.notes) returning id into v_day;
      insert into public.workout_exercises (day_id, organization_id, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max,
        weight_kg, rest_seconds, tempo, rpe, rir, duration_seconds, distance_m, notes)
      select v_day, p_org, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max, weight_kg, rest_seconds, tempo, rpe, rir,
        duration_seconds, distance_m, notes from public.workout_exercises where day_id = d.id;
    end loop;
  end loop;
end $$;

create or replace function public.create_program_draft(p_program uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.workout_programs; v_latest uuid; v_next int; v_new uuid;
begin
  select * into p from public.workout_programs where id = p_program;
  if not found or not private.has_permission(p.organization_id, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_new from public.workout_program_versions where program_id = p_program and status = 'draft';
  if v_new is not null then return v_new; end if;
  select id into v_latest from public.workout_program_versions where program_id = p_program order by version desc limit 1;
  select coalesce(max(version), 0) + 1 into v_next from public.workout_program_versions where program_id = p_program;
  insert into public.workout_program_versions (program_id, organization_id, version, created_by)
  values (p_program, p.organization_id, v_next, (select auth.uid())) returning id into v_new;
  if v_latest is not null then perform private.copy_version_structure(v_latest, v_new, p.organization_id); end if;
  return v_new;
end $$;

-- Programm duplizieren (z. B. Vorlage → Kunde, oder als Vorlage speichern)
create or replace function public.duplicate_workout_program(p_program uuid, p_name text, p_is_template boolean default false, p_client uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.workout_programs; v_src uuid; v_new_prog uuid; v_new_ver uuid;
begin
  select * into p from public.workout_programs where id = p_program;
  if not found or not private.has_permission(p.organization_id, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.organization_id = p.organization_id) then
    raise exception 'client_not_in_org' using errcode = '42501';
  end if;
  select id into v_src from public.workout_program_versions where program_id = p_program
    order by (status = 'draft') asc, version desc limit 1;
  insert into public.workout_programs (organization_id, name, description, goal, is_template, client_id, derived_from, created_by)
  values (p.organization_id, p_name, p.description, p.goal, p_is_template, p_client, p.id, (select auth.uid())) returning id into v_new_prog;
  insert into public.workout_program_versions (program_id, organization_id, version, created_by)
  values (v_new_prog, p.organization_id, 1, (select auth.uid())) returning id into v_new_ver;
  if v_src is not null then perform private.copy_version_structure(v_src, v_new_ver, p.organization_id); end if;
  return v_new_prog;
end $$;

-- Gültige Version für ein Datum (neueste veröffentlichte mit effective_from <= Datum)
create or replace function public.program_version_on(p_program uuid, p_date date)
returns uuid language sql stable security invoker set search_path = '' as $$
  select id from public.workout_program_versions
  where program_id = p_program and status in ('published', 'superseded') and effective_from <= p_date
  order by effective_from desc, version desc limit 1;
$$;

revoke all on function public.create_workout_program, public.save_program_structure, public.publish_program_version,
  public.create_program_draft, public.duplicate_workout_program from public, anon;
grant execute on function public.create_workout_program, public.save_program_structure, public.publish_program_version,
  public.create_program_draft, public.duplicate_workout_program, public.program_version_on, public.estimate_1rm to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.exercises enable row level security;
alter table public.exercise_media enable row level security;
alter table public.exercise_alternatives enable row level security;
alter table public.workout_programs enable row level security;
alter table public.workout_program_versions enable row level security;
alter table public.workout_weeks enable row level security;
alter table public.workout_days enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.program_assignments enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.personal_records enable row level security;

-- Übungen: Bibliothek für alle Angemeldeten; eigene für Mitglieder (inkl. Kunden) der Organisation
create policy exercises_select on public.exercises for select to authenticated
  using (organization_id is null or private.is_org_member(organization_id));
create policy exercises_write on public.exercises for insert to authenticated
  with check (organization_id is not null and source = 'custom' and private.has_permission(organization_id, 'exercises.manage'));
create policy exercises_update on public.exercises for update to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'))
  with check (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'));
create policy exercises_delete on public.exercises for delete to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'));

create policy exercise_media_select on public.exercise_media for select to authenticated
  using (organization_id is null or private.is_org_member(organization_id));
create policy exercise_media_write on public.exercise_media for all to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'))
  with check (organization_id is not null and private.has_permission(organization_id, 'exercises.manage')
    and exists (select 1 from public.exercises x where x.id = exercise_id and (x.organization_id is null or x.organization_id = exercise_media.organization_id)));

create policy exercise_alt_select on public.exercise_alternatives for select to authenticated
  using (organization_id is null or private.is_org_member(organization_id));
create policy exercise_alt_write on public.exercise_alternatives for all to authenticated
  using (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'))
  with check (organization_id is not null and private.has_permission(organization_id, 'exercises.manage'));

-- Programme: Team mit Trainingsrechten; Kunden nur zugewiesene Programme (lesend)
create or replace function private.client_has_program(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.program_assignments a where a.program_id = p_program
    and a.status in ('scheduled', 'active', 'paused', 'completed') and private.is_own_client(a.client_id));
$$;
create or replace function private.can_read_program(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_programs p where p.id = p_program and (
    (private.is_org_staff(p.organization_id) and (p.client_id is null or private.can_staff_access_client(p.client_id)))
    or private.client_has_program(p.id)));
$$;
create or replace function private.version_program(p_version uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select program_id from public.workout_program_versions where id = p_version;
$$;
create or replace function private.week_program(p_week uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select v.program_id from public.workout_weeks w join public.workout_program_versions v on v.id = w.version_id where w.id = p_week;
$$;
create or replace function private.day_program(p_day uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select v.program_id from public.workout_days d join public.workout_weeks w on w.id = d.week_id
  join public.workout_program_versions v on v.id = w.version_id where d.id = p_day;
$$;
grant execute on all functions in schema private to authenticated;

create policy programs_select on public.workout_programs for select to authenticated using (
  (private.is_org_staff(organization_id) and (client_id is null or private.can_staff_access_client(client_id)))
  or private.client_has_program(id)
);
create policy programs_update on public.workout_programs for update to authenticated
  using (private.has_permission(organization_id, 'training.manage'))
  with check (private.has_permission(organization_id, 'training.manage'));
create policy programs_delete on public.workout_programs for delete to authenticated
  using (private.has_permission(organization_id, 'training.manage'));
-- Insert nur über create_workout_program / duplicate_workout_program

-- Kunden sehen nur veröffentlichte Versionen
create policy versions_select on public.workout_program_versions for select to authenticated using (
  private.can_read_program(program_id) and (status <> 'draft' or private.is_org_staff(organization_id))
);
create policy weeks_select on public.workout_weeks for select to authenticated using (
  exists (select 1 from public.workout_program_versions v where v.id = version_id)
);
create policy days_select on public.workout_days for select to authenticated using (
  exists (select 1 from public.workout_weeks w where w.id = week_id)
);
create policy wex_select on public.workout_exercises for select to authenticated using (
  exists (select 1 from public.workout_days d where d.id = day_id)
);

create policy assignments_select on public.program_assignments for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy assignments_insert on public.program_assignments for insert to authenticated with check (
  private.can_staff_client_perm(client_id, 'training.manage')
  and exists (select 1 from public.workout_programs p where p.id = program_id and p.organization_id = program_assignments.organization_id)
  and exists (select 1 from public.clients c where c.id = client_id and c.organization_id = program_assignments.organization_id)
);
create policy assignments_update on public.program_assignments for update to authenticated
  using (private.can_staff_client_perm(client_id, 'training.manage'))
  with check (private.can_staff_client_perm(client_id, 'training.manage'));
create policy assignments_delete on public.program_assignments for delete to authenticated
  using (private.can_staff_client_perm(client_id, 'training.manage'));

-- Sessions/Sätze: Kunde schreibt eigene; Team mit Zugriff liest (und darf korrigieren mit training.manage)
create policy sessions_select on public.workout_sessions for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy sessions_insert_own on public.workout_sessions for insert to authenticated with check (private.is_own_client(client_id));
create policy sessions_update on public.workout_sessions for update to authenticated
  using (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'))
  with check (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'));
create policy sessions_delete_own on public.workout_sessions for delete to authenticated using (private.is_own_client(client_id) and status <> 'completed');

create policy sets_select on public.workout_sets for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy sets_insert_own on public.workout_sets for insert to authenticated with check (private.is_own_client(client_id));
create policy sets_update on public.workout_sets for update to authenticated
  using (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'))
  with check (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'));
create policy sets_delete_own on public.workout_sets for delete to authenticated using (private.is_own_client(client_id));

create policy prs_select on public.personal_records for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
