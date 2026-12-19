-- =====================================================================
-- Runde 4 (ohne laufende Kosten), Paket Ernährung:
--   * client_imported_recipes: per Link importierte Rezepte (schema.org), nur Text und Nährwerte je Portion.
--   * client_food_prices: Preise je Packung für den Protein-Preis-Rechner (€ je 20 g Eiweiß).
-- Der Kunde pflegt beides selbst, der Coach darf mitlesen (wie Tagesdaten).
-- =====================================================================

create or replace function private.valid_text_list(p text[], max_items int, max_len int)
returns boolean language sql immutable set search_path = '' as $$
  select p is not null and cardinality(p) <= max_items and not exists (select 1 from unnest(p) x where x is null or char_length(x) > max_len)
$$;
grant execute on function private.valid_text_list(text[], int, int) to authenticated, service_role;

create table public.client_imported_recipes (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  source_url text not null check (source_url ~ '^https://' and char_length(source_url) <= 500),
  name text not null check (char_length(name) between 1 and 160),
  servings smallint not null default 1 check (servings between 1 and 100),
  minutes smallint check (minutes between 1 and 2880),
  ingredients text[] not null default '{}' check (private.valid_text_list(ingredients, 60, 200)),
  steps text[] not null default '{}' check (private.valid_text_list(steps, 40, 1000)),
  kcal numeric(6,1) check (kcal between 0 and 5000),
  protein_g numeric(5,1) check (protein_g between 0 and 500),
  carbs_g numeric(5,1) check (carbs_g between 0 and 1000),
  fat_g numeric(5,1) check (fat_g between 0 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_imported_recipes_client_idx on public.client_imported_recipes (client_id, created_at desc);
create trigger client_imported_recipes_touch before update on public.client_imported_recipes for each row execute function private.touch_updated_at();
create trigger client_imported_recipes_client_org before insert on public.client_imported_recipes for each row execute function private.check_client_org();
create trigger client_imported_recipes_protect before update on public.client_imported_recipes for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'source_url', 'created_at');

create table public.client_food_prices (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  protein_per_100 numeric(5,1) not null check (protein_per_100 > 0 and protein_per_100 <= 100),
  pack_g numeric(7,1) not null check (pack_g > 0 and pack_g <= 20000),
  price_cents integer not null check (price_cents between 1 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_food_prices_client_idx on public.client_food_prices (client_id);
create trigger client_food_prices_touch before update on public.client_food_prices for each row execute function private.touch_updated_at();
create trigger client_food_prices_client_org before insert on public.client_food_prices for each row execute function private.check_client_org();
create trigger client_food_prices_protect before update on public.client_food_prices for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

-- Obergrenzen je Kunde (100 Rezepte, 60 Preise)
create or replace function private.s2_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'client_imported_recipes' and (select count(*) from public.client_imported_recipes where client_id = new.client_id) >= 100 then
    raise exception 'recipe_limit' using errcode = '23514';
  end if;
  if tg_table_name = 'client_food_prices' and (select count(*) from public.client_food_prices where client_id = new.client_id) >= 60 then
    raise exception 'price_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger client_imported_recipes_limit before insert on public.client_imported_recipes for each row execute function private.s2_limits();
create trigger client_food_prices_limit before insert on public.client_food_prices for each row execute function private.s2_limits();

alter table public.client_imported_recipes enable row level security;
alter table public.client_food_prices enable row level security;
create policy client_imported_recipes_select on public.client_imported_recipes for select to authenticated using (private.can_view_daily(client_id));
create policy client_imported_recipes_write on public.client_imported_recipes for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy client_food_prices_select on public.client_food_prices for select to authenticated using (private.can_view_daily(client_id));
create policy client_food_prices_write on public.client_food_prices for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
grant select, insert, update, delete on public.client_imported_recipes, public.client_food_prices to authenticated;
