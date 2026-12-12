-- Lebensmittelsuche: Treffer mitten in Wörtern nur noch auf Deutsch (zusammengesetzte Wörter wie „Haferflocken“).
-- Auf Englisch und Türkisch zählen nur Wortanfänge, damit z. B. „muz“ (Banane) nicht „Domuz …“ (Schwein) findet.

-- Wie food_norm, aber Wortgrenzen bleiben als einzelne Leerzeichen erhalten: „Domuz şinitzel (çiğ)“ → „domuz sinitzel cig“
create or replace function private.food_words(p text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p, '')), 'äöüßıİşğçéèêâàáíîóôúûñ', 'aousiisgceeeaaaiioouun'),
    '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function public.search_base_foods(p_q text, p_lang text default 'de', p_limit int default 20)
returns table (
  id uuid, source_code text, name text, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric,
  unit public.food_unit, portions jsonb, curated boolean, micros jsonb
)
language sql stable security definer set search_path = '' as $$
  with q as (select private.food_norm(left(p_q, 60)) as n),
  direct as (
    select b.id from public.base_foods b, q where char_length(q.n) >= 2 and strpos(b.search_norm, q.n) > 0
      -- Deutsch: auch mitten in zusammengesetzten Wörtern („flocken“ → Haferflocken). Englisch/Türkisch: nur am
      -- Anfang eines Namens, Suchbegriffs oder Worts, sonst trifft „muz“ auf „Domuz …“ oder „elma“ auf „Mandelmasse“.
      and (p_lang = 'de' or strpos(b.search_norm, '|' || q.n) > 0
           or strpos(' ' || private.food_words(coalesce(b.name_tr, '')) || ' ' || private.food_words(coalesce(b.name_en, '')), ' ' || q.n) > 0)
  ),
  -- Tippfehler nur, wenn es kaum direkte Treffer gibt (spart Rechenzeit bei jeder Eingabe)
  fuzzy as (
    select b.id from public.base_foods b, q
    where char_length(q.n) >= 4 and (select count(*) from direct) < 5
      -- Tippfehler in Englisch/Türkisch nur gegen die Namen dieser Sprache (nicht gegen deutsche Wortteile)
      and q.n operator(extensions.<%) (case when p_lang = 'en' then coalesce(nullif(b.norm_en, ''), b.norm_de)
                                            when p_lang = 'tr' then coalesce(nullif(b.norm_tr, ''), nullif(b.norm_en, ''), b.norm_de)
                                            else b.search_norm end)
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

create or replace function public.search_brand_foods(p_q text, p_lang text default 'de', p_limit int default 10)
returns table (
  barcode text, name text, brand text, unit public.food_unit, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric,
  fiber_g numeric, serving_size numeric, serving_label text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tokens text[];
  v_long text;
  v_start text;
begin
  select coalesce(array_agg(t order by char_length(t) desc), '{}') into v_tokens
  from (select distinct private.food_norm(w) as t from regexp_split_to_table(left(coalesce(p_q, ''), 60), '[[:space:]/,;.-]+') w) x
  where char_length(t) >= 2;
  if cardinality(v_tokens) = 0 or char_length(v_tokens[1]) < 3 then
    return;
  end if;
  -- Türkisch/Englisch: Wörter nur am Wortanfang treffen (sonst „muz“ → „domuz“); Deutsch auch in zusammengesetzten Wörtern
  v_start := case when p_lang = 'de' then '' else '|' end;
  v_long := '%' || v_start || v_tokens[1] || '%';
  return query
  select b.barcode, b.name, b.brand, b.unit, b.kcal, b.protein_g, b.carbs_g, b.fat_g, b.fiber_g, b.serving_size, b.serving_label
  from public.brand_foods b
  where b.search_norm like v_long
    and (select bool_and(strpos(b.search_norm, v_start || t) > 0) from unnest(v_tokens) t)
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
