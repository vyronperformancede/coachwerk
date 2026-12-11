-- Persönliche Reihenfolge der Menüpunkte im Coach-Portal (Einstellungen → Menü-Reihenfolge).
-- Gespeichert werden nur Pfade; Sichtbarkeit (Berechtigung, Tarif, Sperre) bestimmt weiterhin der Server.
-- NULL = Standardreihenfolge. Änderbar nur im eigenen Profil (profiles_update_self, RLS).
-- Prüfung: jedes Element ein Portal-Pfad; die Kommazahl muss zur Elementzahl passen
-- (sonst könnte ein einzelnes Element mit Komma die Muster-Prüfung umgehen).
alter table public.profiles add column nav_order text[]
  check (nav_order is null or cardinality(nav_order) = 0
         or (cardinality(nav_order) <= 60
             and length(array_to_string(nav_order, ',')) - length(replace(array_to_string(nav_order, ','), ',', '')) = cardinality(nav_order) - 1
             and array_to_string(nav_order, ',') ~ '^/app(/[a-z0-9-]{1,40}){0,3}(,/app(/[a-z0-9-]{1,40}){0,3})*$'));
