# Grunddatenbank (BLS 4.0)

Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. Karlsruhe.
Kostenfrei und ohne Lizenzbarrieren, ausdrücklich auch für App- und Softwareentwicklung (BLS-4.0-Dokumentation, Abschnitt 9.3).
Download: https://blsdb.de → „BLS-Daten“ → „Download BLS-Daten“.

1. `python3 -I scripts/bls/extract_bls.py <Pfad>/BLS_4_0_Daten_2025_DE.xlsx` schreibt `supabase/seed-data/bls/bls_4_0.csv`
   (Makros je 100 g, Salz, 20 Mikronährstoffe in den Einheiten von `src/lib/nutrition/micros.ts`).
2. Eigene Anzeigenamen (DE/EN/TR), Suchbegriffe und Haushaltsportionen pflegen: `supabase/seed-data/bls/curated.tsv`.
   Portionen sind übliche Haushaltsmaße (Richtwerte), keine BLS-Angaben.
3. `node scripts/bls/build-bls-migration.mjs` erzeugt `supabase/migrations/20261212003100_base_foods_bls_data.sql`
   (idempotent per `on conflict`). Für spätere Änderungen eine neue Migration mit gleichem Inhalt anlegen.
