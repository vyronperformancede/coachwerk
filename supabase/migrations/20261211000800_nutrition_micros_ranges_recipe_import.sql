-- =====================================================================
-- Erweiterung §17: Mikronährstoffe, flexible Zielbereiche, Rezeptimport
-- Keine erfundenen Nährwerte: fehlende Angaben bleiben leer und werden als fehlend gekennzeichnet.
-- =====================================================================

-- Mikronährstoffe je 100 g/ml (Schlüssel werden in der Anwendung gegen eine feste Liste geprüft)
alter table public.foods add column micros jsonb not null default '{}'::jsonb check (jsonb_typeof(micros) = 'object');

-- Zielbereiche: ± Prozent um die Zielwerte (z. B. 1.900–2.100 kcal bei 2.000 kcal und 5 %)
alter table public.nutrition_days
  add column kcal_tolerance_pct smallint check (kcal_tolerance_pct between 0 and 50),
  add column macro_tolerance_pct smallint check (macro_tolerance_pct between 0 and 50);

-- Rezeptimport: Herkunft und noch nicht zugeordnete Zutaten (Nährwerte entstehen nur über zugeordnete Lebensmittel)
alter table public.recipes
  add column source_url text check (source_url is null or (source_url ~ '^https?://' and char_length(source_url) <= 500)),
  add column source_note text check (char_length(source_note) <= 300),
  add column pending_ingredients text[] not null default '{}' check (cardinality(pending_ingredients) <= 100);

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
    insert into public.nutrition_days (version_id, organization_id, sort_order, name, kind, weekdays, kcal_target, protein_target_g, carbs_target_g, fat_target_g, fiber_target_g, water_target_ml, notes, kcal_tolerance_pct, macro_tolerance_pct)
    values (p_version, v.organization_id, di, coalesce(nullif(d ->> 'name', ''), 'Tag'), coalesce(d ->> 'kind', 'custom'),
      coalesce((select array_agg(x::smallint) from jsonb_array_elements_text(coalesce(d -> 'weekdays', '[]')) x), '{}'),
      (d ->> 'kcal_target')::int, (d ->> 'protein_target_g')::int, (d ->> 'carbs_target_g')::int, (d ->> 'fat_target_g')::int,
      (d ->> 'fiber_target_g')::int, (d ->> 'water_target_ml')::int, nullif(d ->> 'notes', ''),
      (d ->> 'kcal_tolerance_pct')::smallint, (d ->> 'macro_tolerance_pct')::smallint)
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


create or replace function private.copy_nutrition_structure(p_from uuid, p_to uuid, p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d record; m record; v_day uuid; v_meal uuid;
begin
  for d in select * from public.nutrition_days where version_id = p_from order by sort_order loop
    insert into public.nutrition_days (version_id, organization_id, sort_order, name, kind, weekdays, kcal_target, protein_target_g, carbs_target_g, fat_target_g, fiber_target_g, water_target_ml, notes, kcal_tolerance_pct, macro_tolerance_pct)
    values (p_to, p_org, d.sort_order, d.name, d.kind, d.weekdays, d.kcal_target, d.protein_target_g, d.carbs_target_g, d.fat_target_g, d.fiber_target_g, d.water_target_ml, d.notes, d.kcal_tolerance_pct, d.macro_tolerance_pct)
    returning id into v_day;
    for m in select * from public.meals where day_id = d.id order by sort_order loop
      insert into public.meals (day_id, organization_id, sort_order, slot, name, time_hint, notes)
      values (v_day, p_org, m.sort_order, m.slot, m.name, m.time_hint, m.notes) returning id into v_meal;
      insert into public.meal_items (meal_id, organization_id, sort_order, food_id, recipe_id, amount, alternative_group, notes)
      select v_meal, p_org, sort_order, food_id, recipe_id, amount, alternative_group, notes from public.meal_items where meal_id = m.id;
    end loop;
  end loop;
end $$;


revoke all on function public.save_nutrition_structure(uuid, jsonb) from public, anon;
grant execute on function public.save_nutrition_structure(uuid, jsonb) to authenticated;
