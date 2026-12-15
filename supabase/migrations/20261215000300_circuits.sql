-- =====================================================================
-- Zirkeltraining: klassischer Zirkel, AMRAP und EMOM
-- Grundsätze:
--   * Ein Zirkel ist eine Gruppe von Übungen desselben Trainingstags (gleicher workout_exercises.group_key).
--     Die Einstellungen der Gruppe (Modus, Runden, Pausen, Zeitlimit, Intervall) liegen als JSON-Liste
--     in workout_days.circuits – sie gehören zur versionierten Planstruktur und werden mitkopiert.
--   * Ergebnisse eines Trainings (geschaffte Runden, Gesamtzeit, Rundenzeiten) liegen in
--     workout_sessions.circuit_results; Gewicht/Wiederholungen je Runde bleiben normale workout_sets
--     (set_index = Runde). RLS der bestehenden Tabellen greift unverändert.
--   * Form der JSON-Daten wird per Check-Funktion erzwungen (keine beliebigen Inhalte).
-- =====================================================================

create or replace function private.valid_circuits(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare c jsonb; v_keys text[] := '{}'; v_key text; v_mode text;
begin
  if p is null then return false; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 8 then return false; end if;
  for c in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(c) <> 'object' then return false; end if;
    v_key := c ->> 'key';
    v_mode := c ->> 'mode';
    if v_key is null or v_key !~ '^[A-Z0-9]{1,2}$' or v_key = any (v_keys) then return false; end if;
    v_keys := v_keys || v_key;
    if v_mode is null or v_mode not in ('circuit', 'amrap', 'emom') then return false; end if;
    if jsonb_typeof(c -> 'rounds') <> 'number' or (c ->> 'rounds')::numeric not between 1 and 20 then return false; end if;
    if jsonb_typeof(c -> 'rest_exercise_s') <> 'number' or (c ->> 'rest_exercise_s')::numeric not between 0 and 600 then return false; end if;
    if jsonb_typeof(c -> 'rest_round_s') <> 'number' or (c ->> 'rest_round_s')::numeric not between 0 and 1800 then return false; end if;
    if c ? 'time_cap_s' and jsonb_typeof(c -> 'time_cap_s') <> 'null'
      and (jsonb_typeof(c -> 'time_cap_s') <> 'number' or (c ->> 'time_cap_s')::numeric not between 60 and 7200) then return false; end if;
    if c ? 'interval_s' and jsonb_typeof(c -> 'interval_s') <> 'null'
      and (jsonb_typeof(c -> 'interval_s') <> 'number' or (c ->> 'interval_s')::numeric not between 10 and 600) then return false; end if;
    if v_mode = 'amrap' and coalesce(jsonb_typeof(c -> 'time_cap_s'), 'null') = 'null' then return false; end if;
    if v_mode = 'emom' and coalesce(jsonb_typeof(c -> 'interval_s'), 'null') = 'null' then return false; end if;
  end loop;
  return true;
end $$;

create or replace function private.valid_circuit_results(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare c jsonb; r jsonb;
begin
  if p is null then return false; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 8 then return false; end if;
  for c in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(c) <> 'object' then return false; end if;
    if coalesce(c ->> 'key', '') !~ '^[A-Z0-9]{1,2}$' then return false; end if;
    if coalesce(c ->> 'mode', '') not in ('circuit', 'amrap', 'emom') then return false; end if;
    if jsonb_typeof(c -> 'rounds_completed') <> 'number' or (c ->> 'rounds_completed')::numeric not between 0 and 500 then return false; end if;
    if jsonb_typeof(c -> 'extra_exercises') <> 'number' or (c ->> 'extra_exercises')::numeric not between 0 and 50 then return false; end if;
    if jsonb_typeof(c -> 'total_seconds') <> 'number' or (c ->> 'total_seconds')::numeric not between 0 and 86400 then return false; end if;
    if jsonb_typeof(c -> 'round_seconds') <> 'array' or jsonb_array_length(c -> 'round_seconds') > 100 then return false; end if;
    for r in select * from jsonb_array_elements(c -> 'round_seconds') loop
      if jsonb_typeof(r) <> 'number' or r::text::numeric not between 0 and 86400 then return false; end if;
    end loop;
  end loop;
  return true;
end $$;

alter table public.workout_days
  add column circuits jsonb not null default '[]'::jsonb
  constraint workout_days_circuits_valid check (private.valid_circuits(circuits));

alter table public.workout_sessions
  add column circuit_results jsonb not null default '[]'::jsonb
  constraint workout_sessions_circuit_results_valid check (private.valid_circuit_results(circuit_results));

-- Struktur speichern: zusätzlich Zirkel-Einstellungen je Tag übernehmen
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
      if d ? 'circuits' and jsonb_typeof(d -> 'circuits') <> 'null' and not private.valid_circuits(d -> 'circuits') then
        raise exception 'invalid_circuits' using errcode = '22023';
      end if;
      insert into public.workout_days (week_id, organization_id, day_index, name, is_rest, notes, circuits)
      values (v_week, v.organization_id, (d ->> 'day_index')::int, nullif(d ->> 'name', ''), coalesce((d ->> 'is_rest')::boolean, false), nullif(d ->> 'notes', ''),
        case when jsonb_typeof(d -> 'circuits') = 'array' then d -> 'circuits' else '[]'::jsonb end)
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

-- Tiefe Kopie einer Version: Zirkel-Einstellungen mitkopieren
create or replace function private.copy_version_structure(p_from uuid, p_to uuid, p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w record; d record; v_week uuid; v_day uuid;
begin
  for w in select * from public.workout_weeks where version_id = p_from order by week_index loop
    insert into public.workout_weeks (version_id, organization_id, week_index, label, phase, is_deload)
    values (p_to, p_org, w.week_index, w.label, w.phase, w.is_deload) returning id into v_week;
    for d in select * from public.workout_days where week_id = w.id order by day_index loop
      insert into public.workout_days (week_id, organization_id, day_index, name, is_rest, notes, circuits)
      values (v_week, p_org, d.day_index, d.name, d.is_rest, d.notes, d.circuits) returning id into v_day;
      insert into public.workout_exercises (day_id, organization_id, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max,
        weight_kg, rest_seconds, tempo, rpe, rir, duration_seconds, distance_m, notes)
      select v_day, p_org, exercise_id, sort_order, group_key, set_type, warmup_sets, sets, reps_min, reps_max, weight_kg, rest_seconds, tempo, rpe, rir,
        duration_seconds, distance_m, notes from public.workout_exercises where day_id = d.id;
    end loop;
  end loop;
end $$;

revoke all on function public.save_program_structure from public, anon;
grant execute on function public.save_program_structure to authenticated;
grant execute on function private.valid_circuits(jsonb), private.valid_circuit_results(jsonb) to authenticated, service_role;
