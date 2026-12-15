-- =====================================================================
-- Anmeldung mit Passkey (Face ID, Touch ID, Fingerabdruck, Windows Hello)
-- * Supabase Auth speichert die Passkeys selbst (auth.webauthn_credentials, nur öffentliche Schlüssel).
-- * Schalter 'auth.passkey' (Standard aus): zeigt die Anmelde-Schaltfläche und die Verwaltung in den Einstellungen.
-- * Ein Passkey ersetzt nur das Passwort (Sitzung aal1). Wer 2FA eingerichtet hat, gibt danach weiterhin den
--   Code ein; der Admin-Bereich verlangt unverändert aal2.
-- =====================================================================

insert into public.feature_flags (key, description, enabled) values
  ('auth.passkey', 'Anmeldung mit Passkey (Face ID / Fingerabdruck) anbieten – vorher Passkeys in Supabase Auth aktivieren', false)
on conflict (key) do nothing;

-- Öffentlich (Anmeldeseite) und für angemeldete Nutzer (Einstellungen)
create or replace function public.passkey_login_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from public.feature_flags f where f.key = 'auth.passkey'), false);
$$;
revoke all on function public.passkey_login_enabled() from public;
grant execute on function public.passkey_login_enabled() to anon, authenticated;
