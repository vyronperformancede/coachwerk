# Markenprodukte aus Open Food Facts (lokaler Auszug)

Damit Markenprodukte schon beim Tippen erscheinen (ohne die Open-Food-Facts-API bei jedem Tastendruck zu belasten),
liegt ein Auszug in `public.brand_foods` (Migration `20261212005000_brand_foods.sql`).

1. Export laden (ca. 1,6 GB): `curl -L -o products.csv.gz https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz`
2. Auszug erzeugen (Deutschland + Türkei, mit Nährwerten, ca. 3 Minuten):
   `python3 -I scripts/off/extract_off.py products.csv.gz subset.tsv`
3. Laden:
   - lokal: `psql … -c "\copy public.brand_foods (barcode,name,brand,unit,kcal,protein_g,carbs_g,fat_g,fiber_g,sugar_g,salt_g,serving_size,serving_label,sold_de,sold_tr,scans) from 'subset.tsv' with (format text, null '')"`
   - Cloud: `SB_REF=… SB_MGMT_TOKEN=… node scripts/off/import-off.mjs subset.tsv`

Zum Aktualisieren alle Schritte wiederholen (z. B. monatlich). Gewählte Produkte werden als `foods` mit Quelle
`open_food_facts` gespeichert und ändern sich durch ein Update nicht.

Lizenz: Open Database License (ODbL) 1.0, © Open-Food-Facts-Mitwirkende. Der Auszug ist eine abgeleitete Datenbank
und unterliegt ebenfalls der ODbL (Namensnennung und Weitergabe unter gleichen Bedingungen auf Anfrage).

## Hinweis Datenbank-Last (Disk IO)

Das Skript übergibt jedes Paket als ein JSON-Literal, damit `pg_stat_statements` nur einen kurzen Eintrag speichert.
Große SQL-Texte in dieser Statistik (z. B. von früheren Importen mit ausgeschriebenen `values`-Listen) werden vom
Supabase-Monitoring jede Minute gelesen und sortiert und können das Disk-IO-Budget aufbrauchen. Nach größeren
manuellen Importen oder Seeds über die Management API daher einmal `select pg_stat_statements_reset();` ausführen.
