-- Erweiterung §14/§15: Trainings-Autoregulation (Progressionsregeln + freigegebene Anpassungen).
-- Vorschläge werden in der Anwendung aus dokumentierten Sätzen berechnet (src/lib/training/analytics.ts)
-- und NIE automatisch angewendet. Eine Freigabe durch den Coach schreibt die Änderung in den Entwurf des
-- individuellen Kundenplans; wirksam wird sie erst mit der Veröffentlichung des Entwurfs (Gültig-ab-Datum).

create table public.progression_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- NULL = Standardregel der Organisation
  client_id uuid references public.clients (id) on delete cascade,
  method text not null default 'double' check (method in ('double', 'reps', 'weight', 'rir', 'rpe')),
  increment_kg numeric(5, 2) not null default 2.5 check (increment_kg > 0 and increment_kg <= 20),
  rep_step smallint not null default 1 check (rep_step between 1 and 5),
  plateau_sessions smallint not null default 4 check (plateau_sessions between 2 and 12),
  deload_percent smallint not null default 10 check (deload_percent between 5 and 40),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index progression_rules_scope on public.progression_rules (organization_id, coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid));
create trigger progression_rules_touch before update on public.progression_rules for each row execute function private.touch_updated_at();
create trigger progression_rules_protect before update on public.progression_rules for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_at');

create or replace function private.progression_rule_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null and not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'client_not_in_org' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger progression_rules_org before insert on public.progression_rules for each row execute function private.progression_rule_org();

create table public.training_adjustments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  program_id uuid references public.workout_programs (id) on delete set null,
  exercise_id uuid references public.exercises (id) on delete set null,
  exercise_name text not null check (char_length(exercise_name) <= 120),
  kind text not null check (kind in ('increase_weight', 'increase_reps', 'decrease_weight', 'deload', 'manual')),
  decision text not null check (decision in ('applied', 'rejected')),
  method text check (method in ('double', 'reps', 'weight', 'rir', 'rpe')),
  reason text check (char_length(reason) <= 60),
  before jsonb not null default '{}'::jsonb,
  after jsonb not null default '{}'::jsonb,
  note text check (char_length(note) <= 1000),
  draft_version_id uuid references public.workout_program_versions (id) on delete set null,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index training_adjustments_client_idx on public.training_adjustments (client_id, created_at desc);
create trigger training_adjustments_client_org before insert on public.training_adjustments for each row execute function private.check_client_org();

alter table public.progression_rules enable row level security;
alter table public.training_adjustments enable row level security;

create policy progression_rules_select on public.progression_rules for select to authenticated using (
  private.has_permission(organization_id, 'training.manage')
  and (client_id is null or private.can_staff_access_client(client_id))
);
create policy progression_rules_write on public.progression_rules for all to authenticated
  using (private.has_permission(organization_id, 'training.manage') and (client_id is null or private.can_staff_access_client(client_id)))
  with check (private.has_permission(organization_id, 'training.manage') and (client_id is null or private.can_staff_access_client(client_id)));

-- Protokoll: lesbar für Team mit Kundenzugriff; Einträge nur über die RPC (Nachvollziehbarkeit)
create policy training_adjustments_select on public.training_adjustments for select to authenticated using (
  private.can_staff_client_perm(client_id, 'training.manage') or private.can_staff_client_perm(client_id, 'progress.view')
);

-- Freigabe eines Vorschlags: schreibt Gewicht/Wiederholungen in den Entwurf des individuellen Kundenplans.
-- p_workout_exercise ist die Übung der aktuell gültigen (veröffentlichten) Version; die passende Übung im
-- Entwurf wird über Woche, Tag, Reihenfolge und Übung gefunden.
create or replace function public.decide_training_adjustment(
  p_workout_exercise uuid, p_decision text, p_kind text, p_method text, p_reason text,
  p_weight numeric default null, p_reps_min int default null, p_reps_max int default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  we public.workout_exercises; d public.workout_days; w public.workout_weeks; v public.workout_program_versions; p public.workout_programs;
  v_draft uuid; v_target uuid; v_id uuid; v_name text;
begin
  if p_decision not in ('applied', 'rejected') then raise exception 'invalid_decision' using errcode = '22023'; end if;
  select * into we from public.workout_exercises where id = p_workout_exercise;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into d from public.workout_days where id = we.day_id;
  select * into w from public.workout_weeks where id = d.week_id;
  select * into v from public.workout_program_versions where id = w.version_id;
  select * into p from public.workout_programs where id = v.program_id;
  if p.client_id is null then raise exception 'program_not_individual' using errcode = 'P0001'; end if;
  if not private.can_staff_client_perm(p.client_id, 'training.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(name_de, '') into v_name from public.exercises where id = we.exercise_id;

  if p_decision = 'applied' then
    if p_weight is not null and (p_weight < 0 or p_weight >= 2000) then raise exception 'invalid_weight' using errcode = '22023'; end if;
    -- Sicherheitsgrenze: höchstens +10 % (mind. 0,5 kg) gegenüber der bisherigen Vorgabe in einem Schritt
    if p_weight is not null and we.weight_kg is not null and p_weight > greatest(we.weight_kg * 1.1, we.weight_kg + 0.5) + 0.001 then
      raise exception 'increase_too_large' using errcode = 'P0001';
    end if;
    if p_reps_min is not null and p_reps_max is not null and p_reps_max < p_reps_min then raise exception 'invalid_reps' using errcode = '22023'; end if;
    v_draft := public.create_program_draft(p.id);
    select x.id into v_target
    from public.workout_exercises x
    join public.workout_days dd on dd.id = x.day_id
    join public.workout_weeks ww on ww.id = dd.week_id
    where ww.version_id = v_draft and ww.week_index = w.week_index and dd.day_index = d.day_index
      and x.sort_order = we.sort_order and x.exercise_id = we.exercise_id;
    if v_target is null then raise exception 'draft_mismatch' using errcode = 'P0001'; end if;
    update public.workout_exercises set
      weight_kg = coalesce(p_weight, weight_kg),
      reps_min = coalesce(p_reps_min, reps_min),
      reps_max = coalesce(p_reps_max, reps_max)
    where id = v_target;
  end if;

  insert into public.training_adjustments (organization_id, client_id, program_id, exercise_id, exercise_name, kind, decision, method, reason,
    before, after, note, draft_version_id, decided_by)
  values (p.organization_id, p.client_id, p.id, we.exercise_id, left(v_name, 120), p_kind, p_decision, p_method, left(p_reason, 60),
    jsonb_build_object('weight_kg', we.weight_kg, 'reps_min', we.reps_min, 'reps_max', we.reps_max),
    case when p_decision = 'applied' then jsonb_build_object('weight_kg', coalesce(p_weight, we.weight_kg), 'reps_min', coalesce(p_reps_min, we.reps_min), 'reps_max', coalesce(p_reps_max, we.reps_max)) else '{}'::jsonb end,
    p_note, v_draft, (select auth.uid()))
  returning id into v_id;
  perform private.write_audit(p.organization_id, 'training.adjustment_' || p_decision, 'client', p.client_id::text, jsonb_build_object('kind', p_kind));
  return v_id;
end $$;

revoke all on function public.decide_training_adjustment from public, anon;
grant execute on function public.decide_training_adjustment to authenticated;
grant execute on all functions in schema private to authenticated;
