-- Ernährungsziele ausbauen, Fastentimer und Supplement-Plan
--  1) Trainings- und Ruhetag-Ziele (Carb Cycling) für eigene Tagesziele; Trainingstag = geplanter Wochentag oder Training an dem Tag
--  2) Adaptives Kalorienziel: wöchentlicher Vorschlag aus protokollierter Zufuhr und Gewichtstrend.
--     Coach-Kunden: das Team (nutrition.manage) bestätigt; Selbst-Tracker (persönlicher Bereich) bestätigen selbst.
--  3) Fastentimer (Intervallfasten) mit Verlauf
--  4) Supplement-Plan zum Abhaken (vom Coach oder selbst angelegt)
-- Ein aktiver Ernährungsplan mit Zielwerten hat weiterhin Vorrang vor eigenen Tageszielen.

-- ---------------------------------------------------------------------
-- 1) Trainings-/Ruhetag-Ziele und Einstellungen für das adaptive Ziel
-- ---------------------------------------------------------------------
alter table public.client_nutrition_settings
  add column rest_kcal_goal int check (rest_kcal_goal between 500 and 10000),
  add column rest_protein_goal_g int check (rest_protein_goal_g between 0 and 1000),
  add column rest_carbs_goal_g int check (rest_carbs_goal_g between 0 and 2000),
  add column rest_fat_goal_g int check (rest_fat_goal_g between 0 and 1000),
  -- Geplante Trainingstage (0 = Montag … 6 = Sonntag); zusätzlich zählt jeder Tag mit protokolliertem Training
  add column training_weekdays smallint[] not null default '{}'
    check (training_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(training_weekdays) <= 7),
  add column adaptive_enabled boolean not null default false,
  -- Gewünschte Gewichtsänderung je Woche in kg (negativ = abnehmen)
  add column weekly_rate_kg numeric(3, 2) not null default 0 check (weekly_rate_kg between -1 and 0.5),
  -- Wer die Ziele zuletzt gesetzt hat (Kunde selbst oder Team); nur über Trigger/RPC
  add column goals_set_by_staff boolean not null default false;
comment on column public.client_nutrition_settings.rest_kcal_goal is 'Tagesziel an Ruhetagen; leer = gleiches Ziel wie an Trainingstagen';
comment on column public.client_nutrition_settings.weekly_rate_kg is 'Ziel-Gewichtsänderung je Woche (kg), Grundlage des adaptiven Kalorienziels';

-- goals_set_by_staff setzt nur die Team-RPC (Kunden überschreiben Ziele selbst → Kennzeichen fällt weg)
create or replace function private.nutrition_settings_goal_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 or coalesce((select auth.role()), '') = 'service_role'
     or current_setting('coachwerk.staff_goals', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' or (new.kcal_goal, new.protein_goal_g, new.carbs_goal_g, new.fat_goal_g, new.rest_kcal_goal, new.rest_protein_goal_g,
                          new.rest_carbs_goal_g, new.rest_fat_goal_g, new.training_weekdays, new.adaptive_enabled, new.weekly_rate_kg)
     is distinct from (old.kcal_goal, old.protein_goal_g, old.carbs_goal_g, old.fat_goal_g, old.rest_kcal_goal, old.rest_protein_goal_g,
                       old.rest_carbs_goal_g, old.rest_fat_goal_g, old.training_weekdays, old.adaptive_enabled, old.weekly_rate_kg) then
    new.goals_set_by_staff := false;
  else
    new.goals_set_by_staff := old.goals_set_by_staff;
  end if;
  return new;
end $$;
create trigger client_nutrition_settings_goal_guard before insert or update on public.client_nutrition_settings
  for each row execute function private.nutrition_settings_goal_guard();

/** Team setzt Ziele eines Kunden (Coach-Kunden ohne eigenen Plan, Carb Cycling, adaptives Ziel). */
create or replace function public.set_client_nutrition_goals(p_client uuid, p_goals jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not private.can_staff_client_perm(p_client, 'nutrition.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select organization_id into v_org from public.clients where id = p_client;
  perform set_config('coachwerk.staff_goals', 'on', true);
  insert into public.client_nutrition_settings as s (client_id, organization_id, kcal_goal, protein_goal_g, carbs_goal_g, fat_goal_g,
    rest_kcal_goal, rest_protein_goal_g, rest_carbs_goal_g, rest_fat_goal_g, training_weekdays, adaptive_enabled, weekly_rate_kg, goals_set_by_staff, updated_at)
  values (p_client, v_org,
    (p_goals ->> 'kcal_goal')::int, (p_goals ->> 'protein_goal_g')::int, (p_goals ->> 'carbs_goal_g')::int, (p_goals ->> 'fat_goal_g')::int,
    (p_goals ->> 'rest_kcal_goal')::int, (p_goals ->> 'rest_protein_goal_g')::int, (p_goals ->> 'rest_carbs_goal_g')::int, (p_goals ->> 'rest_fat_goal_g')::int,
    coalesce((select array_agg(distinct x::smallint order by x::smallint) from jsonb_array_elements_text(coalesce(p_goals -> 'training_weekdays', '[]'::jsonb)) x), '{}'),
    coalesce((p_goals ->> 'adaptive_enabled')::boolean, false), coalesce((p_goals ->> 'weekly_rate_kg')::numeric, 0), true, now())
  on conflict (client_id) do update set
    kcal_goal = excluded.kcal_goal, protein_goal_g = excluded.protein_goal_g, carbs_goal_g = excluded.carbs_goal_g, fat_goal_g = excluded.fat_goal_g,
    rest_kcal_goal = excluded.rest_kcal_goal, rest_protein_goal_g = excluded.rest_protein_goal_g,
    rest_carbs_goal_g = excluded.rest_carbs_goal_g, rest_fat_goal_g = excluded.rest_fat_goal_g,
    training_weekdays = excluded.training_weekdays, adaptive_enabled = excluded.adaptive_enabled,
    weekly_rate_kg = excluded.weekly_rate_kg, goals_set_by_staff = true, updated_at = now();
  perform set_config('coachwerk.staff_goals', 'off', true);
end $$;
revoke execute on function public.set_client_nutrition_goals(uuid, jsonb) from public, anon;
grant execute on function public.set_client_nutrition_goals(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 2) Adaptives Kalorienziel
-- ---------------------------------------------------------------------
create table public.nutrition_target_suggestions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  -- Montag der ausgewerteten Woche (Auswertungsfenster: 14 Tage bis Sonntag dieser Woche)
  week_start date not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed', 'no_change', 'insufficient')),
  reason text check (reason in ('few_logs', 'few_weights', 'no_goal')),
  logged_days smallint not null default 0,
  weigh_ins smallint not null default 0,
  avg_intake_kcal int,
  weight_trend_kg_week numeric(5, 2),
  estimated_tdee_kcal int,
  weekly_rate_kg numeric(3, 2) not null default 0,
  current_kcal int,
  suggested_kcal int,
  applied_kcal int,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, week_start)
);
create index nutrition_target_suggestions_client_idx on public.nutrition_target_suggestions (client_id, week_start desc);
create trigger nutrition_target_suggestions_client_org before insert on public.nutrition_target_suggestions
  for each row execute function private.check_client_org();

alter table public.nutrition_target_suggestions enable row level security;
-- Lesen: Kunde selbst und betreuendes Team; Schreiben ausschließlich über die RPCs unten
create policy nutrition_target_suggestions_select on public.nutrition_target_suggestions for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
grant select on public.nutrition_target_suggestions to authenticated;

/** Darf der aktuelle Benutzer Vorschläge dieses Kunden bestätigen? Selbst-Tracker selbst, sonst das Team mit nutrition.manage. */
create or replace function private.can_decide_nutrition_target(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_staff_client_perm(p_client, 'nutrition.manage')
      or (private.is_own_client(p_client) and exists (
            select 1 from public.clients c join public.organizations o on o.id = c.organization_id
            where c.id = p_client and o.kind = 'personal'));
$$;

/**
 * Vorschlag für eine Woche berechnen (idempotent je Kunde und Woche).
 * Energiebilanz: Verbrauch ≈ Ø Zufuhr − Gewichtstrend × 7700 kcal/kg; Ziel = Verbrauch + Wunschrate × 7700 / 7.
 * Sicherheitsgrenzen: höchstens ±250 kcal Änderung je Woche, nie unter 1200 kcal, auf 10 kcal gerundet.
 */
create or replace function private.compute_nutrition_target(p_client uuid, p_week_start date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid; v_s record; v_end date := p_week_start + 6; v_days int; v_avg numeric; v_weights int; v_span int; v_slope numeric;
  v_tdee numeric; v_current int; v_desired numeric; v_suggested int; v_status text := 'pending'; v_reason text; v_id uuid;
begin
  select organization_id into v_org from public.clients where id = p_client;
  if v_org is null then return null; end if;
  select * into v_s from public.client_nutrition_settings where client_id = p_client;

  -- Zufuhr: Tage im 14-Tage-Fenster mit mindestens 800 kcal (unvollständige Tage verfälschen sonst den Schnitt)
  select count(*), avg(k) into v_days, v_avg from (
    select sum(coalesce(kcal, 0)) k from public.nutrition_logs
    where client_id = p_client and log_date between v_end - 13 and v_end group by log_date
  ) d where k >= 800;
  -- Gewichtstrend: lineare Regression über 21 Tage (robuster als zwei Einzelwerte)
  select count(*), coalesce(max(measured_on) - min(measured_on), 0), regr_slope(value, (measured_on - v_end)::numeric)
    into v_weights, v_span, v_slope
  from public.body_measurements where client_id = p_client and metric_key = 'weight' and measured_on between v_end - 20 and v_end;

  v_current := coalesce(v_s.kcal_goal, round(v_avg / 10) * 10);
  if v_days < 6 then v_status := 'insufficient'; v_reason := 'few_logs';
  elsif v_weights < 3 or v_span < 7 or v_slope is null then v_status := 'insufficient'; v_reason := 'few_weights';
  elsif v_current is null then v_status := 'insufficient'; v_reason := 'no_goal';
  end if;

  if v_status = 'pending' then
    v_tdee := v_avg - v_slope * 7700;
    v_desired := v_tdee + coalesce(v_s.weekly_rate_kg, 0) * 7700 / 7;
    v_suggested := v_current + greatest(-250, least(250, v_desired - v_current));
    v_suggested := greatest(1200, least(6000, round(v_suggested / 10.0) * 10));
    if abs(v_suggested - v_current) < 50 then v_status := 'no_change'; v_suggested := v_current; end if;
  end if;

  insert into public.nutrition_target_suggestions (organization_id, client_id, week_start, status, reason, logged_days, weigh_ins,
    avg_intake_kcal, weight_trend_kg_week, estimated_tdee_kcal, weekly_rate_kg, current_kcal, suggested_kcal)
  values (v_org, p_client, p_week_start, v_status, v_reason, v_days, v_weights, round(v_avg),
    case when v_slope is not null then round(v_slope * 7, 2) end, round(v_tdee), coalesce(v_s.weekly_rate_kg, 0), v_current, v_suggested)
  on conflict (client_id, week_start) do update set
    status = excluded.status, reason = excluded.reason, logged_days = excluded.logged_days, weigh_ins = excluded.weigh_ins,
    avg_intake_kcal = excluded.avg_intake_kcal, weight_trend_kg_week = excluded.weight_trend_kg_week,
    estimated_tdee_kcal = excluded.estimated_tdee_kcal, weekly_rate_kg = excluded.weekly_rate_kg,
    current_kcal = excluded.current_kcal, suggested_kcal = excluded.suggested_kcal, created_at = now()
  where public.nutrition_target_suggestions.status in ('pending', 'insufficient', 'no_change')
  returning id into v_id;

  -- Ältere offene Vorschläge sind mit einer neuen Woche überholt
  update public.nutrition_target_suggestions set status = 'dismissed', decided_at = now()
  where client_id = p_client and status = 'pending' and week_start < p_week_start;

  -- Team informieren, wenn eine Entscheidung ansteht (Coach-Kunden; ohne Zahlen im Text)
  if v_id is not null and v_status = 'pending' then
    perform private.notify(m.user_id, v_org, 'client', 'coach.nutrition_target', '{}'::jsonb,
                           '/app/kunden/' || p_client || '/ernaehrungsziele', 'nutri-target:' || p_client || ':' || p_week_start)
      from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
      join public.organizations o on o.id = v_org and o.kind <> 'personal'
      where a.client_id = p_client;
  end if;
  return v_id;
end $$;

/** Montag der zuletzt abgeschlossenen Woche in der Zeitzone der Organisation. */
create or replace function private.last_full_week_start(p_org uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (date_trunc('week', (now() at time zone coalesce((select timezone from public.organizations where id = p_org), 'Europe/Berlin')))::date - 7);
$$;

/** Wöchentlicher Systemjob: für alle Kunden mit aktiviertem adaptivem Ziel den Vorschlag der letzten Woche anlegen. */
create or replace function public.generate_nutrition_target_suggestions(p_limit int default 500)
returns int language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in
    select s.client_id, private.last_full_week_start(s.organization_id) ws
    from public.client_nutrition_settings s join public.clients c on c.id = s.client_id
    where s.adaptive_enabled and c.archived_at is null
      and not exists (select 1 from public.nutrition_target_suggestions t
                      where t.client_id = s.client_id and t.week_start = private.last_full_week_start(s.organization_id))
    limit greatest(1, least(p_limit, 2000))
  loop
    perform private.compute_nutrition_target(r.client_id, r.ws);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.generate_nutrition_target_suggestions(int) from public, anon, authenticated;
grant execute on function public.generate_nutrition_target_suggestions(int) to service_role;

/** Neu berechnen auf Wunsch (Kunde selbst oder Team), z. B. nach nachgetragenem Gewicht. */
create or replace function public.refresh_nutrition_target_suggestion(p_client uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not (private.is_own_client(p_client) or private.can_staff_client_perm(p_client, 'nutrition.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select organization_id into v_org from public.clients where id = p_client;
  return private.compute_nutrition_target(p_client, private.last_full_week_start(v_org));
end $$;
revoke execute on function public.refresh_nutrition_target_suggestion(uuid) from public, anon;
grant execute on function public.refresh_nutrition_target_suggestion(uuid) to authenticated;

/**
 * Vorschlag annehmen (optional mit angepasstem Wert) oder verwerfen.
 * Annehmen verschiebt Trainings- und Ruhetag-Ziel um dieselbe Differenz; Eiweiß und Fett bleiben, Kohlenhydrate gleichen aus (4 kcal/g).
 */
create or replace function public.decide_nutrition_target_suggestion(p_id uuid, p_accept boolean, p_kcal int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v record; v_new int; v_delta int; v_carbs int;
begin
  select * into v from public.nutrition_target_suggestions where id = p_id for update;
  if v is null or not private.can_decide_nutrition_target(v.client_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v.status <> 'pending' then raise exception 'already_decided' using errcode = '22023'; end if;

  if not p_accept then
    update public.nutrition_target_suggestions set status = 'dismissed', decided_by = (select auth.uid()), decided_at = now() where id = p_id;
    return;
  end if;
  v_new := coalesce(p_kcal, v.suggested_kcal);
  if v_new is null or v_new < 1200 or v_new > 6000 then raise exception 'invalid_kcal' using errcode = '22023'; end if;
  v_delta := v_new - coalesce(v.current_kcal, v_new);
  v_carbs := round(v_delta / 4.0);

  if private.can_staff_client_perm(v.client_id, 'nutrition.manage') then perform set_config('coachwerk.staff_goals', 'on', true); end if;
  insert into public.client_nutrition_settings as s (client_id, organization_id, kcal_goal, updated_at)
  values (v.client_id, v.organization_id, v_new, now())
  on conflict (client_id) do update set
    kcal_goal = v_new,
    carbs_goal_g = case when s.carbs_goal_g is null then null else greatest(0, s.carbs_goal_g + v_carbs) end,
    rest_kcal_goal = case when s.rest_kcal_goal is null then null else greatest(1200, s.rest_kcal_goal + v_delta) end,
    rest_carbs_goal_g = case when s.rest_carbs_goal_g is null then null else greatest(0, s.rest_carbs_goal_g + v_carbs) end,
    updated_at = now();
  perform set_config('coachwerk.staff_goals', 'off', true);

  update public.nutrition_target_suggestions
  set status = 'accepted', applied_kcal = v_new, decided_by = (select auth.uid()), decided_at = now() where id = p_id;

  -- Kunde informieren, wenn das Team ein neues Ziel bestätigt hat
  if (select auth.uid()) is distinct from (select user_id from public.clients where id = v.client_id) then
    perform private.notify(c.user_id, v.organization_id, 'client', 'client.nutrition_target', '{}'::jsonb,
                           '/kunde/ernaehrung', 'nutri-target-ok:' || p_id)
      from public.clients c where c.id = v.client_id and c.user_id is not null;
  end if;
end $$;
revoke execute on function public.decide_nutrition_target_suggestion(uuid, boolean, int) from public, anon;
grant execute on function public.decide_nutrition_target_suggestion(uuid, boolean, int) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Fastentimer
-- ---------------------------------------------------------------------
create table public.fasting_sessions (
  id uuid primary key,  -- vom Server vorab erzeugt
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  started_at timestamptz not null check (started_at > timestamptz '2020-01-01'),
  target_hours numeric(4, 1) not null check (target_hours between 8 and 72),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (ended_at is null or (ended_at > started_at and ended_at - started_at <= interval '7 days'))
);
create index fasting_sessions_client_idx on public.fasting_sessions (client_id, started_at desc);
-- Höchstens ein laufendes Fasten je Kunde
create unique index fasting_sessions_active_uidx on public.fasting_sessions (client_id) where ended_at is null;
create trigger fasting_sessions_client_org before insert on public.fasting_sessions for each row execute function private.check_client_org();
create trigger fasting_sessions_protect before update on public.fasting_sessions for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

alter table public.fasting_sessions enable row level security;
create policy fasting_sessions_select on public.fasting_sessions for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy fasting_sessions_write on public.fasting_sessions for all to authenticated
  using (private.is_own_client(client_id))
  with check (private.is_own_client(client_id) and started_at <= now() + interval '5 minutes');
grant select, insert, update, delete on public.fasting_sessions to authenticated;

-- ---------------------------------------------------------------------
-- 4) Supplement-Plan
-- ---------------------------------------------------------------------
create table public.supplement_items (
  id uuid primary key,  -- vom Server vorab erzeugt
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  dose text check (char_length(dose) <= 60),
  timing text not null default 'morning' check (timing in ('morning', 'noon', 'evening', 'bedtime', 'pre_workout', 'post_workout')),
  -- leer = täglich; sonst Wochentage 0 = Montag … 6 = Sonntag
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  notes text check (char_length(notes) <= 300),
  active boolean not null default true,
  -- vom Team angelegt: Kunde kann abhaken, aber nicht ändern oder löschen
  by_staff boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index supplement_items_client_idx on public.supplement_items (client_id, active, timing, sort_order);
create trigger supplement_items_client_org before insert on public.supplement_items for each row execute function private.check_client_org();
create trigger supplement_items_protect before update on public.supplement_items for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'by_staff', 'created_by', 'created_at');

create or replace function private.supplement_item_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Systemprozesse (Import, Beispieldaten) setzen die Werte selbst
  if coalesce((select auth.role()), '') = 'service_role' then return new; end if;
  new.created_by := (select auth.uid());
  new.by_staff := not private.is_own_client(new.client_id);
  return new;
end $$;
create trigger supplement_items_guard before insert on public.supplement_items for each row execute function private.supplement_item_guard();

alter table public.supplement_items enable row level security;
create policy supplement_items_select on public.supplement_items for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy supplement_items_insert on public.supplement_items for insert to authenticated with check (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'nutrition.manage')
);
create policy supplement_items_update on public.supplement_items for update to authenticated
  using ((private.is_own_client(client_id) and not by_staff) or private.can_staff_client_perm(client_id, 'nutrition.manage'))
  with check ((private.is_own_client(client_id) and not by_staff) or private.can_staff_client_perm(client_id, 'nutrition.manage'));
create policy supplement_items_delete on public.supplement_items for delete to authenticated using (
  (private.is_own_client(client_id) and not by_staff) or private.can_staff_client_perm(client_id, 'nutrition.manage')
);
grant select, insert, update, delete on public.supplement_items to authenticated;

create table public.supplement_intakes (
  item_id uuid not null references public.supplement_items (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  intake_date date not null check (intake_date between date '2020-01-01' and current_date + 1),
  taken_at timestamptz not null default now(),
  primary key (item_id, intake_date)
);
create index supplement_intakes_client_idx on public.supplement_intakes (client_id, intake_date desc);
create trigger supplement_intakes_client_org before insert on public.supplement_intakes for each row execute function private.check_client_org();

alter table public.supplement_intakes enable row level security;
create policy supplement_intakes_select on public.supplement_intakes for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy supplement_intakes_insert on public.supplement_intakes for insert to authenticated with check (
  private.is_own_client(client_id)
  and exists (select 1 from public.supplement_items i where i.id = item_id and i.client_id = supplement_intakes.client_id)
);
create policy supplement_intakes_delete on public.supplement_intakes for delete to authenticated using (private.is_own_client(client_id));
grant select, insert, delete on public.supplement_intakes to authenticated;
