-- Markenprodukte lokal: Auszug aus Open Food Facts (in Deutschland oder der Türkei verkaufte Produkte mit Nährwerten),
-- damit Markenprodukte schon beim Tippen erscheinen, ohne bei jedem Tastendruck die Open-Food-Facts-API zu belasten.
-- Lizenz: Open Database License (ODbL) 1.0, Quelle openfoodfacts.org. Der Auszug ist eine abgeleitete Datenbank
-- und steht ebenfalls unter der ODbL. Daten werden per scripts/off/import-off.mjs geladen (nicht Teil der Migration).

-- Die berechnete Suchspalte nutzt die Normalisierung aus dem Schema private; Importe laufen als postgres oder service_role.
grant usage on schema private to service_role;
grant execute on function private.food_norm(text), private.food_norm_keep_bars(text) to service_role;

create table public.brand_foods (
  barcode text primary key check (barcode ~ '^[0-9]{8,14}$'),
  name text not null check (char_length(name) between 1 and 160),
  brand text check (char_length(brand) <= 120),
  unit public.food_unit not null default 'g',
  kcal numeric(7,2) not null check (kcal >= 0 and kcal <= 1000),
  protein_g numeric(6,2) check (protein_g >= 0 and protein_g <= 100),
  carbs_g numeric(6,2) check (carbs_g >= 0 and carbs_g <= 100),
  fat_g numeric(6,2) check (fat_g >= 0 and fat_g <= 100),
  fiber_g numeric(6,2) check (fiber_g >= 0 and fiber_g <= 100),
  sugar_g numeric(6,2) check (sugar_g >= 0 and sugar_g <= 100),
  salt_g numeric(6,2) check (salt_g >= 0 and salt_g <= 100),
  serving_size numeric(7,2) check (serving_size > 0 and serving_size <= 5000),
  serving_label text check (char_length(serving_label) <= 60),
  sold_de boolean not null default false,
  sold_tr boolean not null default false,
  scans int not null default 0 check (scans >= 0),
  imported_at timestamptz not null default now(),
  -- Wörter aus Name und Marke, normalisiert und mit | getrennt: |ja|haferflocken|zart|
  search_norm text generated always as (
    '|' || private.food_norm_keep_bars(regexp_replace(coalesce(name, '') || ' ' || coalesce(brand, ''), '[[:space:]/,;.-]+', '|', 'g')) || '|'
  ) stored
);
comment on table public.brand_foods is 'Open-Food-Facts-Auszug (ODbL), nur lesbar; Import über scripts/off/import-off.mjs';

alter table public.brand_foods enable row level security;
create policy brand_foods_select on public.brand_foods for select to authenticated using (true);
revoke insert, update, delete, truncate on public.brand_foods from anon, authenticated;

create index brand_foods_search_trgm on public.brand_foods using gin (search_norm extensions.gin_trgm_ops);

-- Suche: jedes Wort der Eingabe muss in Name oder Marke vorkommen. Wortanfänge, Namensbeginn und beliebte Produkte
-- (Scans bei Open Food Facts) zuerst; im türkischen Sprachraum zuerst in der Türkei verkaufte Produkte.
create or replace function public.search_brand_foods(p_q text, p_lang text default 'de', p_limit int default 10)
returns table (
  barcode text, name text, brand text, unit public.food_unit, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric,
  fiber_g numeric, serving_size numeric, serving_label text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tokens text[];
  v_long text;
begin
  select coalesce(array_agg(t order by char_length(t) desc), '{}') into v_tokens
  from (select distinct private.food_norm(w) as t from regexp_split_to_table(left(coalesce(p_q, ''), 60), '[[:space:]/,;.-]+') w) x
  where char_length(t) >= 2;
  if cardinality(v_tokens) = 0 or char_length(v_tokens[1]) < 3 then
    return;
  end if;
  v_long := '%' || v_tokens[1] || '%';
  return query
  select b.barcode, b.name, b.brand, b.unit, b.kcal, b.protein_g, b.carbs_g, b.fat_g, b.fiber_g, b.serving_size, b.serving_label
  from public.brand_foods b
  where b.search_norm like v_long
    and (select bool_and(strpos(b.search_norm, t) > 0) from unnest(v_tokens) t)
  order by
    (select count(*) from unnest(v_tokens) t where strpos(b.search_norm, '|' || t) > 0) * 20
    + (case when private.food_norm(b.name) like v_tokens[cardinality(v_tokens)] || '%' or private.food_norm(b.name) like v_tokens[1] || '%' then 15 else 0 end)
    + (case when p_lang = 'tr' and b.sold_tr then 25 when p_lang <> 'tr' and b.sold_de then 10 else 0 end)
    + least(ln(1 + b.scans) * 4, 30) desc,
    char_length(b.name), b.barcode
  limit least(greatest(coalesce(p_limit, 10), 1), 30);
end
$$;
revoke execute on function public.search_brand_foods(text, text, int) from public, anon;
grant execute on function public.search_brand_foods(text, text, int) to authenticated;
