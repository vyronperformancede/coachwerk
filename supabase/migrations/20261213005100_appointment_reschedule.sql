-- Coaches verschieben und bearbeiten Termine direkt (Entscheidung des Inhabers 2026-12-13, Portal-Test P2-26).
-- Das Bearbeiten selbst läuft über die bestehende Update-Policy (Kalenderrecht); die Überschneidungsprüfung
-- übernimmt der Exclusion-Constraint. Neu: Wird ein geplanter Kundentermin auf eine andere Zeit gelegt,
-- bekommt die Kundin/der Kunde eine Benachrichtigung – außer sie/er hat selbst verschoben.

create or replace function private.appointment_moved_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_tz text;
begin
  if new.status <> 'scheduled' or new.client_id is null or new.starts_at = old.starts_at or new.starts_at < now() then return new; end if;
  select c.user_id into v_user from public.clients c where c.id = new.client_id;
  if v_user is null or v_user = auth.uid() then return new; end if;
  v_tz := coalesce(private.org_tz(new.organization_id), 'Europe/Berlin');
  perform private.notify(v_user, new.organization_id, 'appointment', 'client.appointment_moved',
    jsonb_build_object('date', to_char(new.starts_at at time zone v_tz, 'YYYY-MM-DD HH24:MI'),
                       'previous', to_char(old.starts_at at time zone v_tz, 'YYYY-MM-DD HH24:MI')),
    '/kunde/kalender', 'appt-moved:' || new.id || ':' || extract(epoch from new.starts_at)::bigint);
  return new;
end $$;

create trigger appointments_moved_notify after update of starts_at on public.appointments
  for each row execute function private.appointment_moved_notify();
