-- Persönliche Reihenfolge der Menüpunkte und Menügruppen in der Kunden-App (Klienten und Selbst-Tracker),
-- analog zu profiles.nav_order im Coach-Portal. Gespeichert werden nur Pfade; Sichtbarkeit bestimmt der Server.
-- NULL = Standardreihenfolge. Änderbar nur im eigenen Profil (profiles_update_self, RLS).
-- Prüfung: jedes Element ein Pfad der Kunden-App; die Kommazahl muss zur Elementzahl passen.
alter table public.profiles add column client_nav_order text[]
  check (client_nav_order is null or cardinality(client_nav_order) = 0
         or (cardinality(client_nav_order) <= 60
             and length(array_to_string(client_nav_order, ',')) - length(replace(array_to_string(client_nav_order, ','), ',', '')) = cardinality(client_nav_order) - 1
             and array_to_string(client_nav_order, ',') ~ '^/kunde(/[a-z0-9-]{1,40}){0,3}(,/kunde(/[a-z0-9-]{1,40}){0,3})*$'));
