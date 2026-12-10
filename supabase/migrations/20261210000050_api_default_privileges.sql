-- Standardrechte der API-Rollen im Schema public.
-- Neue Supabase-Cloud-Projekte legen Tabellen, Sequenzen und Funktionen in public ohne Grants für
-- anon/authenticated/service_role an ("Data API: automatically expose new tables" aus). Coachwerk sichert den
-- Zugriff über RLS (jede Tabelle) und gezielte revoke/grant je Funktion ab und erwartet dafür das klassische
-- Supabase-Verhalten, wie es der lokale Stack hat. Diese Migration stellt es vor allen anderen her, damit lokale
-- und gehostete Datenbank identische Rechte haben. Lokal ist sie wirkungsgleich.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant execute on functions to public, anon, authenticated, service_role;
