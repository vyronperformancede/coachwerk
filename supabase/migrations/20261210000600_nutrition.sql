-- =====================================================================
-- Ernährung: Lebensmittel, Rezepte, versionierte Ernährungspläne,
-- Zuweisung, Ernährungs- und Wasserprotokoll, Einstellungen.
-- Nährwerte immer pro 100 g bzw. 100 ml; NULL = unbekannt (nie erfinden).
-- =====================================================================

create type public.food_unit as enum ('g', 'ml');
create type public.meal_slot as enum ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout', 'other');

-- ---------------------------------------------------------------------
-- Lebensmittel (immer organisationsgebunden; Quelle wird gekennzeichnet)
-- ---------------------------------------------------------------------
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  brand text check (char_length(brand) <= 120),
  barcode text check (barcode ~ '^[0-9]{6,14}$'),
  unit public.food_unit not null default 'g',
  kcal numeric(7,2) check (kcal >= 0 and kcal <= 1000),
  protein_g numeric(6,2) check (protein_g >= 0 and protein_g <= 100),
  carbs_g numeric(6,2) check (carbs_g >= 0 and carbs_g <= 100),
  fat_g numeric(6,2) check (fat_g >= 0 and fat_g <= 100),
  fiber_g numeric(6,2) check (fiber_g >= 0 and fiber_g <= 100),
  sugar_g numeric(6,2) check (sugar_g >= 0 and sugar_g <= 100),
  salt_g numeric(6,2) check (salt_g >= 0 and salt_g <= 100),
  serving_size numeric(7,2) check (serving_size > 0 and serving_size <= 5000),
  serving_label text check (char_length(serving_label) <= 60),
  source text not null default 'custom' check (source in ('custom', 'open_food_facts')),
  source_ref text check (char_length(source_ref) <= 64),
  source_retrieved_at timestamptz,
  -- Kunden dürfen eigene Lebensmittel anlegen (nur für sich sichtbar, solange nicht vom Team freigegeben)
  owner_client_id uuid references public.clients (id) on delete cascade,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index foods_org_idx on public.foods (organization_id) where archived_at is null;
create index foods_name_idx on public.foods using gin (to_tsvector('simple', name || ' ' || coalesce(brand, '')));
create unique index foods_org_barcode on public.foods (organization_id, barcode) where barcode is not null and owner_client_id is null and archived_at is null;
create trigger foods_touch before update on public.foods for each row execute function private.touch_updated_at();
create trigger foods_protect before update on public.foods
  for each row execute function private.protect_columns('id', 'organization_id', 'created_by', 'owner_client_id');

-- ---------------------------------------------------------------------
-- Rezepte
-- ---------------------------------------------------------------------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description text check (char_length(description) <= 4000),
  instructions text check (char_length(instructions) <= 10000),
  servings numeric(5,2) not null default 1 check (servings > 0 and servings <= 100),
  prep_minutes smallint check (prep_minutes between 0 and 1440),
  tags text[] not null default '{}',
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_org_idx on public.recipes (organization_id) where archived_at is null;
create trigger recipes_touch before update on public.recipes for each row execute function private.touch_updated_at();
create trigger recipes_protect before update on public.recipes for each row execute function private.protect_columns('id', 'organization_id', 'created_by');

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete restrict,
  amount numeric(7,2) not null check (amount > 0 and amount <= 10000),  -- in g/ml der Lebensmittel-Einheit
  note text check (char_length(note) <= 200),
  sort_order int not null default 0
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id, sort_order);

-- ---------------------------------------------------------------------
-- Ernährungspläne (versioniert wie Trainingspläne)
-- ---------------------------------------------------------------------
create table public.nutrition_plans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 4000),
  is_template boolean not null default false,
  client_id uuid references public.clients (id) on delete cascade,
  derived_from uuid references public.nutrition_plans (id) on delete set null,
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index nutrition_plans_org_idx on public.nutrition_plans (organization_id, is_template) where archived_at is null;
create trigger nutrition_plans_touch before update on public.nutrition_plans for each row execute function private.touch_updated_at();
create trigger nutrition_plans_protect before update on public.nutrition_plans for each row execute function private.protect_columns('id', 'organization_id', 'created_by');

create table public.nutrition_plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.nutrition_plans (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  version int not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  effective_from date,
  published_at timestamptz,
  change_note text check (char_length(change_note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, version)
);
create unique index npv_one_draft on public.nutrition_plan_versions (plan_id) where status = 'draft';

-- Tagestypen: Trainingstag, Ruhetag oder individuelle Wochentage
create table public.nutrition_days (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.nutrition_plan_versions (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sort_order int not null default 0,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'custom' check (kind in ('training', 'rest', 'custom')),
  weekdays smallint[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  kcal_target int check (kcal_target between 0 and 10000),
  protein_target_g int check (protein_target_g between 0 and 1000),
  carbs_target_g int check (carbs_target_g between 0 and 2000),
  fat_target_g int check (fat_target_g between 0 and 1000),
  fiber_target_g int check (fiber_target_g between 0 and 300),
  water_target_ml int check (water_target_ml between 0 and 10000),
  notes text check (char_length(notes) <= 2000)
);
create index nutrition_days_version_idx on public.nutrition_days (version_id, sort_order);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.nutrition_days (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sort_order int not null default 0,
  slot public.meal_slot not null default 'other',
  name text check (char_length(name) <= 80),
  time_hint text check (time_hint ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes text check (char_length(notes) <= 1000)
);
create index meals_day_idx on public.meals (day_id, sort_order);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sort_order int not null default 0,
  food_id uuid references public.foods (id) on delete restrict,
  recipe_id uuid references public.recipes (id) on delete restrict,
  amount numeric(7,2) not null check (amount > 0 and amount <= 10000),  -- g/ml bzw. Portionen beim Rezept
  alternative_group smallint,  -- gleiche Zahl = austauschbare Alternativen
  notes text check (char_length(notes) <= 200),
  check ((food_id is null) <> (recipe_id is null))
);
create index meal_items_meal_idx on public.meal_items (meal_id, sort_order);

create table public.nutrition_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  plan_id uuid not null references public.nutrition_plans (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  start_date date not null,
  end_date date,
  status text not null default 'active' check (status in ('scheduled', 'active', 'completed', 'cancelled')),
  assigned_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index nutrition_assignments_client_idx on public.nutrition_assignments (client_id, status);
create trigger nutrition_assignments_touch before update on public.nutrition_assignments for each row execute function private.touch_updated_at();
create trigger nutrition_assignments_protect before update on public.nutrition_assignments
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'plan_id');

-- ---------------------------------------------------------------------
-- Protokoll des Kunden (Snapshots der Nährwerte zum Zeitpunkt des Eintrags)
-- ---------------------------------------------------------------------
create table public.nutrition_logs (
  id uuid primary key,  -- clientseitig erzeugt (idempotent)
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  log_date date not null,
  slot public.meal_slot not null default 'other',
  food_id uuid references public.foods (id) on delete set null,
  recipe_id uuid references public.recipes (id) on delete set null,
  name text not null check (char_length(name) between 1 and 160),
  amount numeric(7,2) not null check (amount > 0 and amount <= 10000),
  unit text not null default 'g' check (unit in ('g', 'ml', 'serving')),
  kcal numeric(7,1) check (kcal >= 0),
  protein_g numeric(6,1) check (protein_g >= 0),
  carbs_g numeric(6,1) check (carbs_g >= 0),
  fat_g numeric(6,1) check (fat_g >= 0),
  fiber_g numeric(6,1) check (fiber_g >= 0),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index nutrition_logs_client_date_idx on public.nutrition_logs (client_id, log_date);
create trigger nutrition_logs_touch before update on public.nutrition_logs for each row execute function private.touch_updated_at();
create trigger nutrition_logs_protect before update on public.nutrition_logs
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id');

create table public.water_logs (
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  log_date date not null,
  ml int not null default 0 check (ml between 0 and 20000),
  updated_at timestamptz not null default now(),
  primary key (client_id, log_date)
);

-- Coach-Feedback zu einem Ernährungstag
create table public.nutrition_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  log_date date not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index nutrition_feedback_client_idx on public.nutrition_feedback (client_id, log_date desc);

-- Einstellungen & freiwillige Angaben des Kunden
create table public.client_nutrition_settings (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  hide_calories boolean not null default false,
  hide_body_weight boolean not null default false,
  preferences text check (char_length(preferences) <= 2000),
  -- Allergien/Unverträglichkeiten sind Gesundheitsdaten: nur mit ausdrücklicher Einwilligung speichern
  allergies text check (char_length(allergies) <= 2000),
  allergies_consent_at timestamptz,
  updated_at timestamptz not null default now(),
  check (allergies is null or allergies_consent_at is not null)
);
create trigger client_nutrition_settings_protect before update on public.client_nutrition_settings
  for each row execute function private.protect_columns('client_id', 'organization_id');

-- Favoriten (pro Benutzer) und gespeicherte Mahlzeiten (pro Kunde)
create table public.food_favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, food_id)
);

create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 40),
  created_at timestamptz not null default now()
);
create index saved_meals_client_idx on public.saved_meals (client_id);

-- Konsistenz: Org-Bezug von Kindtabellen
create or replace function private.check_client_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger nutrition_logs_client_org before insert on public.nutrition_logs for each row execute function private.check_client_org();
create trigger water_logs_client_org before insert on public.water_logs for each row execute function private.check_client_org();
create trigger saved_meals_client_org before insert on public.saved_meals for each row execute function private.check_client_org();
create trigger client_nutrition_settings_client_org before insert on public.client_nutrition_settings for each row execute function private.check_client_org();
create trigger nutrition_feedback_client_org before insert on public.nutrition_feedback for each row execute function private.check_client_org();
create trigger nutrition_assignments_client_org before insert on public.nutrition_assignments for each row execute function private.check_client_org();

-- ---------------------------------------------------------------------
-- RPCs: Plan anlegen, Struktur speichern, veröffentlichen, Entwurf, duplizieren
-- ---------------------------------------------------------------------
create or replace function public.create_nutrition_plan(p_org uuid, p_name text, p_is_template boolean default false, p_description text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_plan uuid;
begin
  if not private.has_permission(p_org, 'nutrition.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.nutrition_plans (organization_id, name, description, is_template, created_by)
  values (p_org, p_name, p_description, p_is_template, (select auth.uid())) returning id into v_plan;
  insert into public.nutrition_plan_versions (plan_id, organization_id, version, created_by) values (v_plan, p_org, 1, (select auth.uid()));
  return v_plan;
end $$;

-- p_structure: [{name, kind, weekdays[], kcal_target, …, meals:[{slot, name, time_hint, notes, items:[{food_id|recipe_id, amount, alternative_group, notes}]}]}]
create or replace function public.save_nutrition_structure(p_version uuid, p_structure jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.nutrition_plan_versions; d jsonb; m jsonb; i jsonb; v_day uuid; v_meal uuid; di int := 0; mi int; ii int;
begin
  select * into v from public.nutrition_plan_versions where id = p_version for update;
  if not found or not private.has_permission(v.organization_id, 'nutrition.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.status <> 'draft' then raise exception 'version_not_draft' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_structure) <> 'array' or jsonb_array_length(p_structure) > 14 then raise exception 'invalid_structure' using errcode = '22023'; end if;

  delete from public.nutrition_days where version_id = p_version;
  for d in select * from jsonb_array_elements(p_structure) loop
    insert into public.nutrition_days (version_id, organization_id, sort_order, name, kind, weekdays, kcal_target, protein_target_g, carbs_target_g, fat_target_g, fiber_target_g, water_target_ml, notes)
    values (p_version, v.organization_id, di, coalesce(nullif(d ->> 'name', ''), 'Tag'), coalesce(d ->> 'kind', 'custom'),
      coalesce((select array_agg(x::smallint) from jsonb_array_elements_text(coalesce(d -> 'weekdays', '[]')) x), '{}'),
      (d ->> 'kcal_target')::int, (d ->> 'protein_target_g')::int, (d ->> 'carbs_target_g')::int, (d ->> 'fat_target_g')::int,
      (d ->> 'fiber_target_g')::int, (d ->> 'water_target_ml')::int, nullif(d ->> 'notes', ''))
    returning id into v_day;
    di := di + 1; mi := 0;
    for m in select * from jsonb_array_elements(coalesce(d -> 'meals', '[]')) loop
      insert into public.meals (day_id, organization_id, sort_order, slot, name, time_hint, notes)
      values (v_day, v.organization_id, mi, coalesce((m ->> 'slot')::public.meal_slot, 'other'), nullif(m ->> 'name', ''), nullif(m ->> 'time_hint', ''), nullif(m ->> 'notes', ''))
      returning id into v_meal;
      mi := mi + 1; ii := 0;
      for i in select * from jsonb_array_elements(coalesce(m -> 'items', '[]')) loop
        if (i ->> 'food_id') is not null and not exists (select 1 from public.foods f where f.id = (i ->> 'food_id')::uuid and f.organization_id = v.organization_id and f.owner_client_id is null) then
          raise exception 'food_not_allowed' using errcode = '42501';
        end if;
        if (i ->> 'recipe_id') is not null and not exists (select 1 from public.recipes r where r.id = (i ->> 'recipe_id')::uuid and r.organization_id = v.organization_id) then
          raise exception 'recipe_not_allowed' using errcode = '42501';
        end if;
        insert into public.meal_items (meal_id, organization_id, sort_order, food_id, recipe_id, amount, alternative_group, notes)
        values (v_meal, v.organization_id, ii, (i ->> 'food_id')::uuid, (i ->> 'recipe_id')::uuid, (i ->> 'amount')::numeric,
          (i ->> 'alternative_group')::smallint, nullif(i ->> 'notes', ''));
        ii := ii + 1;
      end loop;
    end loop;
  end loop;
end $$;

create or replace function public.publish_nutrition_version(p_version uuid, p_effective_from date default current_date, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.nutrition_plan_versions;
begin
  select * into v from public.nutrition_plan_versions where id = p_version for update;
  if not found or not private.has_permission(v.organization_id, 'nutrition.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.status <> 'draft' then raise exception 'version_not_draft' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.nutrition_days where version_id = p_version) then raise exception 'version_empty' using errcode = 'P0001'; end if;
  update public.nutrition_plan_versions set status = 'published', effective_from = coalesce(p_effective_from, current_date), published_at = now(), change_note = p_note
  where id = p_version;
  perform private.write_audit(v.organization_id, 'nutrition_plan.published', 'nutrition_plan', v.plan_id::text, jsonb_build_object('version', v.version));
end $$;

create or replace function private.copy_nutrition_structure(p_from uuid, p_to uuid, p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d record; m record; v_day uuid; v_meal uuid;
begin
  for d in select * from public.nutrition_days where version_id = p_from order by sort_order loop
    insert into public.nutrition_days (version_id, organization_id, sort_order, name, kind, weekdays, kcal_target, protein_target_g, carbs_target_g, fat_target_g, fiber_target_g, water_target_ml, notes)
    values (p_to, p_org, d.sort_order, d.name, d.kind, d.weekdays, d.kcal_target, d.protein_target_g, d.carbs_target_g, d.fat_target_g, d.fiber_target_g, d.water_target_ml, d.notes)
    returning id into v_day;
    for m in select * from public.meals where day_id = d.id order by sort_order loop
      insert into public.meals (day_id, organization_id, sort_order, slot, name, time_hint, notes)
      values (v_day, p_org, m.sort_order, m.slot, m.name, m.time_hint, m.notes) returning id into v_meal;
      insert into public.meal_items (meal_id, organization_id, sort_order, food_id, recipe_id, amount, alternative_group, notes)
      select v_meal, p_org, sort_order, food_id, recipe_id, amount, alternative_group, notes from public.meal_items where meal_id = m.id;
    end loop;
  end loop;
end $$;

create or replace function public.create_nutrition_draft(p_plan uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.nutrition_plans; v_latest uuid; v_next int; v_new uuid;
begin
  select * into p from public.nutrition_plans where id = p_plan;
  if not found or not private.has_permission(p.organization_id, 'nutrition.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_new from public.nutrition_plan_versions where plan_id = p_plan and status = 'draft';
  if v_new is not null then return v_new; end if;
  select id into v_latest from public.nutrition_plan_versions where plan_id = p_plan order by version desc limit 1;
  select coalesce(max(version), 0) + 1 into v_next from public.nutrition_plan_versions where plan_id = p_plan;
  insert into public.nutrition_plan_versions (plan_id, organization_id, version, created_by) values (p_plan, p.organization_id, v_next, (select auth.uid())) returning id into v_new;
  if v_latest is not null then perform private.copy_nutrition_structure(v_latest, v_new, p.organization_id); end if;
  return v_new;
end $$;

create or replace function public.duplicate_nutrition_plan(p_plan uuid, p_name text, p_is_template boolean default false, p_client uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.nutrition_plans; v_src uuid; v_new_plan uuid; v_new_ver uuid;
begin
  select * into p from public.nutrition_plans where id = p_plan;
  if not found or not private.has_permission(p.organization_id, 'nutrition.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.organization_id = p.organization_id) then
    raise exception 'client_not_in_org' using errcode = '42501';
  end if;
  select id into v_src from public.nutrition_plan_versions where plan_id = p_plan order by (status = 'draft') asc, version desc limit 1;
  insert into public.nutrition_plans (organization_id, name, description, is_template, client_id, derived_from, created_by)
  values (p.organization_id, p_name, p.description, p_is_template, p_client, p.id, (select auth.uid())) returning id into v_new_plan;
  insert into public.nutrition_plan_versions (plan_id, organization_id, version, created_by) values (v_new_plan, p.organization_id, 1, (select auth.uid())) returning id into v_new_ver;
  if v_src is not null then perform private.copy_nutrition_structure(v_src, v_new_ver, p.organization_id); end if;
  return v_new_plan;
end $$;

create or replace function public.nutrition_version_on(p_plan uuid, p_date date)
returns uuid language sql stable security invoker set search_path = '' as $$
  select id from public.nutrition_plan_versions
  where plan_id = p_plan and status = 'published' and effective_from <= p_date
  order by effective_from desc, version desc limit 1;
$$;

revoke all on function public.create_nutrition_plan, public.save_nutrition_structure, public.publish_nutrition_version,
  public.create_nutrition_draft, public.duplicate_nutrition_plan from public, anon;
grant execute on function public.create_nutrition_plan, public.save_nutrition_structure, public.publish_nutrition_version,
  public.create_nutrition_draft, public.duplicate_nutrition_plan, public.nutrition_version_on to authenticated;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.foods enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.nutrition_plans enable row level security;
alter table public.nutrition_plan_versions enable row level security;
alter table public.nutrition_days enable row level security;
alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.nutrition_assignments enable row level security;
alter table public.nutrition_logs enable row level security;
alter table public.water_logs enable row level security;
alter table public.nutrition_feedback enable row level security;
alter table public.client_nutrition_settings enable row level security;
alter table public.food_favorites enable row level security;
alter table public.saved_meals enable row level security;

-- Lebensmittel: Team der Org liest alle; Kunden lesen Org-Lebensmittel + eigene
create policy foods_select on public.foods for select to authenticated using (
  (owner_client_id is null and private.is_org_member(organization_id))
  or (owner_client_id is not null and private.can_access_client(owner_client_id))
);
create policy foods_insert on public.foods for insert to authenticated with check (
  (owner_client_id is null and private.has_permission(organization_id, 'nutrition.manage'))
  or (owner_client_id is not null and private.is_own_client(owner_client_id) and source = 'custom'
      and exists (select 1 from public.clients c where c.id = owner_client_id and c.organization_id = foods.organization_id))
);
create policy foods_update on public.foods for update to authenticated
  using ((owner_client_id is null and private.has_permission(organization_id, 'nutrition.manage')) or (owner_client_id is not null and private.is_own_client(owner_client_id)))
  with check ((owner_client_id is null and private.has_permission(organization_id, 'nutrition.manage')) or (owner_client_id is not null and private.is_own_client(owner_client_id)));

create policy recipes_select on public.recipes for select to authenticated using (private.is_org_member(organization_id));
create policy recipes_write on public.recipes for all to authenticated
  using (private.has_permission(organization_id, 'nutrition.manage'))
  with check (private.has_permission(organization_id, 'nutrition.manage'));
create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated using (private.is_org_member(organization_id));
create policy recipe_ingredients_write on public.recipe_ingredients for all to authenticated
  using (private.has_permission(organization_id, 'nutrition.manage'))
  with check (private.has_permission(organization_id, 'nutrition.manage')
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.organization_id = recipe_ingredients.organization_id)
    and exists (select 1 from public.foods f where f.id = food_id and f.organization_id = recipe_ingredients.organization_id and f.owner_client_id is null));

create or replace function private.client_has_nutrition_plan(p_plan uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.nutrition_assignments a where a.plan_id = p_plan
    and a.status in ('scheduled', 'active', 'completed') and private.is_own_client(a.client_id));
$$;
create or replace function private.can_read_nutrition_plan(p_plan uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.nutrition_plans p where p.id = p_plan and (
    (private.is_org_staff(p.organization_id) and (p.client_id is null or private.can_staff_access_client(p.client_id)))
    or private.client_has_nutrition_plan(p.id)));
$$;
grant execute on all functions in schema private to authenticated;

create policy nutrition_plans_select on public.nutrition_plans for select to authenticated using (
  (private.is_org_staff(organization_id) and (client_id is null or private.can_staff_access_client(client_id)))
  or private.client_has_nutrition_plan(id)
);
create policy nutrition_plans_update on public.nutrition_plans for update to authenticated
  using (private.has_permission(organization_id, 'nutrition.manage'))
  with check (private.has_permission(organization_id, 'nutrition.manage'));

create policy npv_select on public.nutrition_plan_versions for select to authenticated using (
  private.can_read_nutrition_plan(plan_id) and (status <> 'draft' or private.is_org_staff(organization_id))
);
create policy nutrition_days_select on public.nutrition_days for select to authenticated using (
  exists (select 1 from public.nutrition_plan_versions v where v.id = version_id)
);
create policy meals_select on public.meals for select to authenticated using (
  exists (select 1 from public.nutrition_days d where d.id = day_id)
);
create policy meal_items_select on public.meal_items for select to authenticated using (
  exists (select 1 from public.meals m where m.id = meal_id)
);

create policy nutrition_assignments_select on public.nutrition_assignments for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy nutrition_assignments_insert on public.nutrition_assignments for insert to authenticated with check (
  private.can_staff_client_perm(client_id, 'nutrition.manage')
  and exists (select 1 from public.nutrition_plans p where p.id = plan_id and p.organization_id = nutrition_assignments.organization_id)
);
create policy nutrition_assignments_update on public.nutrition_assignments for update to authenticated
  using (private.can_staff_client_perm(client_id, 'nutrition.manage'))
  with check (private.can_staff_client_perm(client_id, 'nutrition.manage'));

-- Protokolle: Kunde schreibt eigene; Team mit Zugriff liest
create policy nutrition_logs_select on public.nutrition_logs for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy nutrition_logs_insert on public.nutrition_logs for insert to authenticated with check (private.is_own_client(client_id));
create policy nutrition_logs_update on public.nutrition_logs for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy nutrition_logs_delete on public.nutrition_logs for delete to authenticated using (private.is_own_client(client_id));

create policy water_logs_select on public.water_logs for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy water_logs_write on public.water_logs for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create policy nutrition_feedback_select on public.nutrition_feedback for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy nutrition_feedback_insert on public.nutrition_feedback for insert to authenticated with check (
  author_id = (select auth.uid()) and private.can_staff_client_perm(client_id, 'nutrition.manage')
);
create policy nutrition_feedback_delete on public.nutrition_feedback for delete to authenticated using (author_id = (select auth.uid()));

create policy client_nutrition_settings_select on public.client_nutrition_settings for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy client_nutrition_settings_write on public.client_nutrition_settings for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create policy food_favorites_own on public.food_favorites for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.is_org_member(organization_id)
    and exists (select 1 from public.foods f where f.id = food_id and f.organization_id = food_favorites.organization_id));

create policy saved_meals_select on public.saved_meals for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy saved_meals_write on public.saved_meals for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
