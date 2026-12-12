-- Grunddatenbank für Lebensmittel (für alle Organisationen gleich, nur lesbar)
-- Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. Karlsruhe.
-- Kostenfrei und ohne Lizenzbarrieren bereitgestellt (BLS-4.0-Dokumentation, Abschnitt 9.3).
-- Daten: Migration 20261212003100 (erzeugt durch scripts/bls/build-bls-migration.mjs).

create extension if not exists pg_trgm with schema extensions;

-- Suchschreibweise: klein, ohne Umlaute/Sonderzeichen-Unterschiede, ohne Leer- und Satzzeichen
create or replace function private.food_norm(p text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(
    translate(lower(coalesce(p, '')), 'äöüßıİşğçéèêâàáíîóôúûñ', 'aousiisgceeeaaaiioouun'),
    '[^a-z0-9]', '', 'g')
$$;

-- Wie food_norm, aber | bleibt als Trenner zwischen Suchbegriffen erhalten
create or replace function private.food_norm_keep_bars(p text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select regexp_replace(
    translate(lower(coalesce(p, '')), 'äöüßıİşğçéèêâàáíîóôúûñ', 'aousiisgceeeaaaiioouun'),
    '[^a-z0-9|]', '', 'g')
$$;

create table public.base_foods (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'bls' check (source in ('bls')),
  source_code text not null unique check (char_length(source_code) between 1 and 16),
  source_name_de text not null check (char_length(source_name_de) between 1 and 200),
  name_de text not null check (char_length(name_de) between 1 and 160),
  name_en text check (char_length(name_en) <= 160),
  name_tr text check (char_length(name_tr) <= 160),
  -- Suchbegriffe (DE/EN/TR), mit | getrennt, z. B. |haferflocken|oats|yulaf|
  aliases text not null default '' check (char_length(aliases) <= 1000),
  unit public.food_unit not null default 'g',
  kcal numeric(7,2) check (kcal >= 0 and kcal <= 1000),
  protein_g numeric(6,2) check (protein_g >= 0 and protein_g <= 100),
  carbs_g numeric(6,2) check (carbs_g >= 0 and carbs_g <= 100),
  fat_g numeric(6,2) check (fat_g >= 0 and fat_g <= 100),
  fiber_g numeric(6,2) check (fiber_g >= 0 and fiber_g <= 100),
  sugar_g numeric(6,2) check (sugar_g >= 0 and sugar_g <= 100),
  salt_g numeric(6,2) check (salt_g >= 0 and salt_g <= 100),
  micros jsonb not null default '{}'::jsonb check (jsonb_typeof(micros) = 'object'),
  -- Haushaltsmaße: [{"de":"1 EL","en":"1 tbsp","tr":"1 yemek kaşığı","g":10}, …]
  portions jsonb not null default '[]'::jsonb check (jsonb_typeof(portions) = 'array'),
  curated boolean not null default false,
  norm_de text generated always as (private.food_norm(name_de)) stored,
  norm_en text generated always as (private.food_norm(name_en)) stored,
  norm_tr text generated always as (private.food_norm(name_tr)) stored,
  search_norm text generated always as (
    '|' || private.food_norm(name_de) || '|' || private.food_norm(name_en) || '|' || private.food_norm(name_tr)
    || '|' || private.food_norm(source_name_de) || private.food_norm_keep_bars('|' || aliases || '|')
  ) stored,
  created_at timestamptz not null default now()
);

alter table public.base_foods enable row level security;
create policy base_foods_select on public.base_foods for select to authenticated using (true);
revoke insert, update, delete on public.base_foods from authenticated, anon;
grant select on public.base_foods to authenticated;

create index base_foods_search_trgm on public.base_foods using gin (search_norm extensions.gin_trgm_ops);

-- Lebensmittel aus der Grunddatenbank werden bei Auswahl in die Organisation übernommen (Quelle „bls“)
alter table public.foods drop constraint foods_source_check;
alter table public.foods add constraint foods_source_check check (source in ('custom', 'open_food_facts', 'bls'));

-- Suche in der Grunddatenbank, nach Relevanz sortiert. Kuratierte Grundnahrungsmittel und Treffer am Wortanfang zuerst,
-- zusammengesetzte Gerichte (BLS-Gruppen X/Y) nachrangig, Tippfehler über Trigramm-Ähnlichkeit.
-- security definer, weil die Normalisierung im Schema private liegt; liest nur die ohnehin lesbare Grunddatenbank.
create or replace function public.search_base_foods(p_q text, p_lang text default 'de', p_limit int default 20)
returns table (
  id uuid, source_code text, name text, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric,
  unit public.food_unit, portions jsonb, curated boolean, micros jsonb
)
language sql stable security definer set search_path = '' as $$
  with q as (select private.food_norm(left(p_q, 60)) as n),
  direct as (
    select b.id from public.base_foods b, q where char_length(q.n) >= 2 and strpos(b.search_norm, q.n) > 0
  ),
  -- Tippfehler nur, wenn es kaum direkte Treffer gibt (spart Rechenzeit bei jeder Eingabe)
  fuzzy as (
    select b.id from public.base_foods b, q
    where char_length(q.n) >= 4 and (select count(*) from direct) < 5 and q.n operator(extensions.<%) b.search_norm
  ),
  hits as (
    select b.*, q.n,
      case when p_lang = 'en' then coalesce(b.name_en, b.name_de)
           when p_lang = 'tr' then coalesce(b.name_tr, b.name_en, b.name_de)
           else b.name_de end as display,
      case when p_lang = 'en' then coalesce(nullif(b.norm_en, ''), b.norm_de)
           when p_lang = 'tr' then coalesce(nullif(b.norm_tr, ''), nullif(b.norm_en, ''), b.norm_de)
           else b.norm_de end as dnorm
    from public.base_foods b, q
    where b.id in (select id from direct union select id from fuzzy)
  )
  select h.id, h.source_code, h.display, h.kcal, h.protein_g, h.carbs_g, h.fat_g, h.fiber_g, h.unit, h.portions, h.curated, h.micros
  from hits h
  order by
    (case when h.curated and strpos(h.search_norm, '|' || h.n || '|') > 0 then 100
          when h.curated and strpos(h.search_norm, '|' || h.n) > 0 then 45 else 0 end)
    + (case when h.curated then 30 else 0 end)
    + (case when h.dnorm = h.n then 40 when h.dnorm like h.n || '%' then 30
            when strpos(h.search_norm, '|' || h.n) > 0 then 20 when strpos(h.search_norm, h.n) > 0 then 10 else 0 end)
    + (case when left(h.source_code, 1) in ('X', 'Y') then -25 else 0 end)
    + extensions.word_similarity(h.n, h.search_norm) * 20 desc,
    char_length(h.display), h.display
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;
revoke execute on function public.search_base_foods(text, text, int) from public, anon;
grant execute on function public.search_base_foods(text, text, int) to authenticated;
