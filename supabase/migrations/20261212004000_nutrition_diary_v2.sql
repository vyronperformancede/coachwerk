-- Ernährungstagebuch 2.0 (Aufbau nach Tagebuch-Prinzip: Tag → Mahlzeiten → Einträge)
--  * Haushaltsmaße je Lebensmittel (z. B. „1 EL“ = 10 g), damit Portionen per Chip gewählt werden können
--  * Anzeige der gewählten Portion im Protokoll („6 × 1 EL“), Nährwerte bleiben serverseitig aus Gramm berechnet
--  * Eigene Tagesziele für Kunden/Selbst-Tracker (ein Ernährungsplan des Coaches hat Vorrang)

alter table public.foods
  add column portions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(portions) = 'array' and jsonb_array_length(portions) <= 12);
comment on column public.foods.portions is 'Haushaltsmaße [{label, g}] in der Sprache bei Übernahme, z. B. aus dem BLS';

-- Bereits übernommene Grunddatenbank-Lebensmittel erhalten ihre Haushaltsmaße (deutsche Bezeichnung)
update public.foods f
set portions = coalesce((
  select jsonb_agg(jsonb_build_object('label', p->>'de', 'g', (p->>'g')::numeric))
  from public.base_foods b, jsonb_array_elements(b.portions) p
  where b.source_code = f.source_ref
), '[]'::jsonb)
where f.source = 'bls';

alter table public.nutrition_logs
  add column portion_label text check (char_length(portion_label) <= 80);
comment on column public.nutrition_logs.portion_label is 'Anzeige der gewählten Portion, z. B. „6 × 1 EL“; leer bei Gramm-Eingabe';

alter table public.client_nutrition_settings
  add column kcal_goal int check (kcal_goal between 500 and 10000),
  add column protein_goal_g int check (protein_goal_g between 0 and 1000),
  add column carbs_goal_g int check (carbs_goal_g between 0 and 2000),
  add column fat_goal_g int check (fat_goal_g between 0 and 1000);
comment on column public.client_nutrition_settings.kcal_goal is 'Eigenes Tagesziel; ein aktiver Ernährungsplan hat Vorrang';
