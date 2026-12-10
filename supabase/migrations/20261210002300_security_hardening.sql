-- Phase 31: Sicherheitsprüfung – Härtung
-- Funktionen, die nur angemeldete Nutzer aufrufen dürfen, sind für anon nicht ausführbar
-- (die Funktionen prüfen Rechte zusätzlich selbst; dies ist eine zweite Verteidigungslinie).
revoke execute on function public.request_checkin(uuid, uuid, date) from public, anon;
revoke execute on function public.save_checkin_template(uuid, uuid, text, text, jsonb) from public, anon;
revoke execute on function public.submit_checkin(uuid, jsonb, text, boolean, boolean) from public, anon;
revoke execute on function public.sync_due_checkins(uuid) from public, anon;
grant execute on function public.request_checkin(uuid, uuid, date) to authenticated;
grant execute on function public.save_checkin_template(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.submit_checkin(uuid, jsonb, text, boolean, boolean) to authenticated;
grant execute on function public.sync_due_checkins(uuid) to authenticated, service_role;

-- Künftige Funktionen sind standardmäßig nicht für anon ausführbar; öffentliche RPCs brauchen ein explizites GRANT.
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;
