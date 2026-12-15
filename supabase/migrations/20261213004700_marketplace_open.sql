-- Öffentlich: Ist „Coach finden“ schon geöffnet (genug freigegebene Coaches)?
-- Die Preisseite und die Startseite bewerben „Coach finden“ erst dann als Premium-Vorteil;
-- vorher steht dort „bald verfügbar“ (Entscheidung des Inhabers, 2026-12-13).
create or replace function public.marketplace_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.marketplace_available();
$$;
revoke all on function public.marketplace_open() from public;
grant execute on function public.marketplace_open() to anon, authenticated;
