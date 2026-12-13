-- Bezahlte Termine: Kunden zahlen einen Termintyp mit Preis direkt bei der Buchung über das EIGENE Stripe-Konto
-- des Coaches (Stripe Connect, Direct Charge – gleicher Weg wie Zahlungslinks und „Jetzt buchen“).
-- * Ein Termintyp mit Preis ist für Kunden nur buchbar, wenn die Organisation Online-Zahlungen annehmen kann
--   (Tariffunktion „payments“ + Stripe-Konto mit charges_enabled). Zusätzlich prüft der Server den Schalter
--   STRIPE_CONNECT_ENABLED, bevor er überhaupt einen Zahlungslink erzeugt.
-- * Die Buchung reserviert das Zeitfenster 35 Minuten („Zahlung ausstehend“). Ohne Zahlungseingang gibt der
--   Systemjob den Termin wieder frei und storniert die offene Forderung. Der Stripe-Checkout läuft nach 30 Minuten ab.
-- * Zahlungseingang (Webhook) bestätigt den Termin automatisch; kam die Zahlung nach der Freigabe und ist das
--   Zeitfenster inzwischen belegt, erhält das Team einen Hinweis zur Erstattung.
-- * An Stripe gehen nur der Name des Termintyps und der Betrag – keine Coaching- oder Gesundheitsdaten.

-- ---------------------------------------------------------------------
-- Preis je Termintyp
-- ---------------------------------------------------------------------
alter table public.appointment_types add column price_cents int check (price_cents is null or price_cents between 50 and 10000000);
alter table public.appointment_types add column currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$');

-- ---------------------------------------------------------------------
-- Zahlungsbezug am Termin (nur Systemfunktionen setzen diese Felder)
-- ---------------------------------------------------------------------
alter table public.appointments add column payment_id uuid references public.coaching_payments (id) on delete set null;
alter table public.appointments add column payment_hold_until timestamptz;
create index appointments_payment_idx on public.appointments (payment_id) where payment_id is not null;
create index appointments_hold_idx on public.appointments (payment_hold_until) where payment_hold_until is not null;
create trigger appointments_protect_payment before update on public.appointments for each row
  execute function private.protect_columns('payment_id', 'payment_hold_until');

create or replace function private.appointment_payment_insert_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (new.payment_id is not null or new.payment_hold_until is not null) then
    raise exception 'column_protected: payment_id' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger appointments_payment_insert before insert on public.appointments for each row
  execute function private.appointment_payment_insert_guard();

-- ---------------------------------------------------------------------
-- Erstgespräch-Formulare (öffentliche Buchung ohne Konto) bleiben kostenlos
-- ---------------------------------------------------------------------
create or replace function private.lead_form_free_booking_type()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.booking_type_id is not null
     and exists (select 1 from public.appointment_types t where t.id = new.booking_type_id and t.price_cents is not null) then
    raise exception 'paid_type_not_allowed' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger lead_forms_free_booking_type before insert or update of booking_type_id on public.lead_forms for each row
  execute function private.lead_form_free_booking_type();

create or replace function private.appointment_type_price_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.price_cents is not null and (tg_op = 'INSERT' or old.price_cents is null)
     and exists (select 1 from public.lead_forms f where f.booking_type_id = new.id) then
    raise exception 'type_used_by_form' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger appointment_types_price_guard before insert or update of price_cents on public.appointment_types for each row
  execute function private.appointment_type_price_guard();

-- ---------------------------------------------------------------------
-- Kundenbuchung: bei Preis Zeitfenster reservieren und offene Forderung anlegen
-- ---------------------------------------------------------------------
create or replace function public.book_appointment(p_type uuid, p_host uuid, p_start timestamptz, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_type public.appointment_types;
  v_client uuid;
  v_id uuid := gen_random_uuid();
  v_payment uuid;
  v_tz text;
  v_day date;
begin
  select * into v_type from public.appointment_types where id = p_type and archived_at is null and client_bookable;
  if v_type.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select c.id into v_client from public.clients c where c.organization_id = v_type.organization_id and c.user_id = auth.uid() and private.is_own_client(c.id);
  if v_client is null or not exists (select 1 from public.bookable_hosts() h where h.user_id = p_host) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_type.price_cents is not null then
    if not private.org_accepts_online_bookings(v_type.organization_id) then
      raise exception 'payment_unavailable' using errcode = '55000';
    end if;
    -- Missbrauchsschutz: höchstens zwei gleichzeitig reservierte, unbezahlte Termine je Kunde
    if (select count(*) from public.appointments a where a.client_id = v_client and a.status = 'scheduled' and a.payment_hold_until > now()) >= 2 then
      raise exception 'rate_limited' using errcode = '54000';
    end if;
  end if;
  if not exists (select 1 from private.free_slots(p_type, p_host, (p_start at time zone 'UTC')::date - 1, (p_start at time zone 'UTC')::date + 1) s
                 where s.starts_at = p_start) then
    raise exception 'slot_unavailable' using errcode = '23P01';
  end if;
  if v_type.price_cents is not null then
    select timezone into v_tz from public.organizations where id = v_type.organization_id;
    v_day := (p_start at time zone coalesce(v_tz, 'Europe/Berlin'))::date;
    v_payment := gen_random_uuid();
    insert into public.coaching_payments (id, organization_id, client_id, description, amount_cents, currency, due_date, service_period_start, service_period_end)
    values (v_payment, v_type.organization_id, v_client, left(v_type.name, 200), v_type.price_cents, v_type.currency,
            private.org_today(v_type.organization_id), v_day, v_day);
  end if;
  insert into public.appointments (id, organization_id, type_id, kind, title, description, host_user_id, client_id, starts_at, ends_at,
                                   buffer_min, location, location_detail, booked_by_client, created_by, payment_id, payment_hold_until)
  values (v_id, v_type.organization_id, v_type.id, v_type.kind, v_type.name, nullif(btrim(coalesce(p_note, '')), ''), p_host, v_client,
          p_start, p_start + make_interval(mins => v_type.duration_min), v_type.buffer_min, v_type.location, v_type.location_detail, true, auth.uid(),
          v_payment, case when v_payment is not null then now() + interval '35 minutes' end);
  return v_id;
exception when exclusion_violation then
  raise exception 'slot_unavailable' using errcode = '23P01';
end $$;

-- Kunde sagt ab: bis zur Absagefrist; ein noch unbezahlter (reservierter) Termin jederzeit – die offene Forderung wird storniert
create or replace function public.client_cancel_appointment(p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
  v_notice int;
  v_unpaid boolean;
begin
  select * into v_appt from public.appointments where id = p_id;
  if v_appt.id is null or v_appt.client_id is null or not private.is_own_client(v_appt.client_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'not_scheduled' using errcode = '22023'; end if;
  v_unpaid := v_appt.payment_hold_until is not null;
  select coalesce((select cancel_notice_hours from public.appointment_types where id = v_appt.type_id), 24) into v_notice;
  if not v_unpaid and v_appt.starts_at < now() + make_interval(hours => v_notice) then raise exception 'cancel_window_closed' using errcode = '42501'; end if;
  update public.appointments set status = 'cancelled', cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''), cancelled_by = auth.uid(), cancelled_at = now(),
    payment_hold_until = null
  where id = p_id;
  if v_unpaid and v_appt.payment_id is not null then
    update public.coaching_payments set status = 'void', checkout_url = null, checkout_expires_at = null where id = v_appt.payment_id and status = 'open';
  end if;
end $$;

-- Kunde verschiebt: wie bisher; ein noch unbezahlter Termin wird zuerst bezahlt
create or replace function public.client_reschedule_appointment(p_id uuid, p_start timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
  v_type public.appointment_types;
begin
  select * into v_appt from public.appointments where id = p_id;
  if v_appt.id is null or v_appt.client_id is null or not private.is_own_client(v_appt.client_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_appt.status <> 'scheduled' or v_appt.type_id is null then raise exception 'not_reschedulable' using errcode = '22023'; end if;
  if v_appt.payment_hold_until is not null then raise exception 'payment_pending' using errcode = '22023'; end if;
  select * into v_type from public.appointment_types where id = v_appt.type_id;
  if v_appt.starts_at < now() + make_interval(hours => v_type.cancel_notice_hours) then raise exception 'cancel_window_closed' using errcode = '42501'; end if;
  if not exists (select 1 from private.free_slots(v_type.id, v_appt.host_user_id, (p_start at time zone 'UTC')::date - 1, (p_start at time zone 'UTC')::date + 1, p_id) s
                 where s.starts_at = p_start) then
    raise exception 'slot_unavailable' using errcode = '23P01';
  end if;
  update public.appointments set starts_at = p_start, ends_at = p_start + (v_appt.ends_at - v_appt.starts_at) where id = p_id;
exception when exclusion_violation then
  raise exception 'slot_unavailable' using errcode = '23P01';
end $$;

-- ---------------------------------------------------------------------
-- Zahlungsstatus → Termin
-- ---------------------------------------------------------------------
create or replace function private.appointment_payment_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  v_name text;
  v_date text;
  v_tz text;
begin
  if new.status is not distinct from old.status then return new; end if;
  for a in select * from public.appointments where payment_id = new.id loop
    select timezone into v_tz from public.organizations where id = a.organization_id;
    v_date := to_char(a.starts_at at time zone coalesce(v_tz, 'Europe/Berlin'), 'DD.MM.YYYY HH24:MI');
    select btrim(c.first_name || ' ' || coalesce(c.last_name, '')) into v_name from public.clients c where c.id = a.client_id;
    if new.status = 'paid' then
      if a.status = 'scheduled' then
        update public.appointments set payment_hold_until = null where id = a.id;
        perform private.notify(a.host_user_id, a.organization_id, 'payment', 'coach.appointment_paid', jsonb_build_object('name', v_name, 'date', v_date),
          '/app/kalender/' || a.id::text, 'appointment-paid:' || a.id::text);
      elsif a.status = 'cancelled' and a.cancel_reason = 'payment_timeout' then
        -- Zahlung kam nach der Freigabe: Termin wiederherstellen, falls das Zeitfenster noch frei ist und in der Zukunft liegt
        begin
          if a.starts_at <= now() then raise exception 'slot_in_past' using errcode = '23P01'; end if;
          update public.appointments set status = 'scheduled', payment_hold_until = null, cancel_reason = null, cancelled_at = null, cancelled_by = null
          where id = a.id;
          perform private.notify(a.host_user_id, a.organization_id, 'payment', 'coach.appointment_paid', jsonb_build_object('name', v_name, 'date', v_date),
            '/app/kalender/' || a.id::text, 'appointment-paid:' || a.id::text);
        exception when exclusion_violation then
          perform private.notify(m.user_id, a.organization_id, 'payment', 'coach.appointment_paid_late', jsonb_build_object('name', v_name, 'date', v_date),
            '/app/zahlungen/' || new.id::text, 'appointment-paid-late:' || a.id::text)
          from public.organization_members m
          where m.organization_id = a.organization_id and m.status = 'active'
            and (m.user_id = a.host_user_id or m.role = 'owner'
                 or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'payments.manage'));
        end;
      end if;
    elsif new.status = 'void' and a.status = 'scheduled' and a.payment_hold_until is not null then
      -- Forderung storniert, bevor bezahlt wurde: Reservierung aufheben
      update public.appointments set status = 'cancelled', cancel_reason = 'payment_timeout', payment_hold_until = null where id = a.id;
    end if;
  end loop;
  return new;
end $$;
create trigger coaching_payments_appointment_sync after update of status on public.coaching_payments for each row
  execute function private.appointment_payment_sync();

-- Systemjob: abgelaufene Reservierungen freigeben und deren offene Forderungen stornieren (nur Service-Role)
create or replace function public.release_unpaid_appointments(p_limit int default 200)
returns int language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_payments uuid[];
begin
  select array_agg(id), array_agg(payment_id) filter (where payment_id is not null) into v_ids, v_payments
  from (select id, payment_id from public.appointments
        where status = 'scheduled' and payment_hold_until is not null and payment_hold_until < now()
        order by payment_hold_until limit greatest(1, least(coalesce(p_limit, 200), 1000)) for update skip locked) s;
  if v_ids is null then return 0; end if;
  update public.appointments set status = 'cancelled', cancel_reason = 'payment_timeout', payment_hold_until = null, cancelled_at = now()
  where id = any (v_ids);
  if v_payments is not null then
    update public.coaching_payments set status = 'void', checkout_url = null, checkout_expires_at = null
    where id = any (v_payments) and status = 'open';
  end if;
  return coalesce(array_length(v_ids, 1), 0);
end $$;

-- Kann die eigene Organisation Online-Zahlungen annehmen? (für die Buchungsseite der Kunden und die Termintyp-Einstellungen)
create or replace function public.org_online_payments_ready(p_org uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.org_accepts_online_bookings(p_org);
end $$;
revoke execute on function public.org_online_payments_ready(uuid) from public, anon;
grant execute on function public.org_online_payments_ready(uuid) to authenticated;

revoke execute on function public.release_unpaid_appointments(int) from public, anon, authenticated;
grant execute on function public.release_unpaid_appointments(int) to service_role;
revoke execute on function public.book_appointment(uuid, uuid, timestamptz, text) from anon, public;
revoke execute on function public.client_cancel_appointment(uuid, text) from anon, public;
revoke execute on function public.client_reschedule_appointment(uuid, timestamptz) from anon, public;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, text) to authenticated;
grant execute on function public.client_cancel_appointment(uuid, text) to authenticated;
grant execute on function public.client_reschedule_appointment(uuid, timestamptz) to authenticated;

grant execute on all functions in schema private to authenticated;
