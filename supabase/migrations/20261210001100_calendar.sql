-- Kalender und Terminbuchung.
-- Grundsätze:
--   * Termine gehören einer Organisation und einem Gastgeber (Teammitglied); optional einem Kunden.
--   * Doppelbuchungen eines Gastgebers verhindert ein Exclusion-Constraint (btree_gist).
--   * Kunden buchen, sagen ab und verschieben ausschließlich über RPCs (Fristen, Verfügbarkeit, zugewiesene Coaches).
--   * Verfügbarkeiten gelten in der Zeitzone der Organisation; gespeichert wird immer timestamptz (UTC).
--   * Videokonferenz: nur manuell hinterlegter Link; Google/Microsoft/Zoom-Integrationen benötigen Zugangsdaten (offen).

create extension if not exists btree_gist with schema extensions;

create type public.appointment_kind as enum ('training', 'checkin', 'coaching_call', 'consultation', 'custom');
create type public.appointment_status as enum ('scheduled', 'cancelled', 'completed', 'no_show');
create type public.appointment_location as enum ('in_person', 'video', 'phone');

-- Mitgliederbezogene Rechteprüfung (für andere Personen als den Aufrufer)
create or replace function private.user_has_permission(p_org uuid, p_user uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  with m as (
    select om.id, om.role from public.organization_members om
    join public.organizations o on o.id = om.organization_id and o.status = 'active'
    where om.organization_id = p_org and om.user_id = p_user and om.status = 'active'
  )
  select case
    when not exists (select 1 from m) then false
    when (select role from m) = 'owner' then true
    else coalesce(
      (select o.granted from public.member_permission_overrides o where o.member_id = (select id from m) and o.permission_key = p_permission),
      exists (select 1 from public.role_permissions rp where rp.role = (select role from m) and rp.permission_key = p_permission))
  end;
$$;

create table public.appointment_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  kind public.appointment_kind not null default 'coaching_call',
  duration_min int not null check (duration_min between 5 and 480),
  buffer_min int not null default 0 check (buffer_min between 0 and 120),
  location public.appointment_location not null default 'video',
  location_detail text check (char_length(location_detail) <= 300),
  client_bookable boolean not null default true,
  min_notice_hours int not null default 24 check (min_notice_hours between 0 and 720),
  cancel_notice_hours int not null default 24 check (cancel_notice_hours between 0 and 720),
  max_days_ahead int not null default 60 check (max_days_ahead between 1 and 365),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index appointment_types_org_idx on public.appointment_types (organization_id) where archived_at is null;
create trigger appointment_types_touch before update on public.appointment_types for each row execute function private.touch_updated_at();
create trigger appointment_types_protect before update on public.appointment_types for each row
  execute function private.protect_columns('id', 'organization_id', 'created_at');

-- Wöchentliche Verfügbarkeit eines Teammitglieds (Zeitzone der Organisation), 0 = Montag
create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index availability_rules_user_idx on public.availability_rules (organization_id, user_id, weekday);

-- Abwesenheiten / geblockte Zeiträume
create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index availability_exceptions_user_idx on public.availability_exceptions (user_id, starts_at);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  type_id uuid references public.appointment_types (id) on delete set null,
  kind public.appointment_kind not null default 'custom',
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  host_user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  buffer_min int not null default 0 check (buffer_min between 0 and 120),
  -- Ende inkl. Puffer (per Trigger gesetzt, für das Überschneidungsverbot)
  blocked_until timestamptz not null default now(),
  location public.appointment_location not null default 'video',
  location_detail text check (char_length(location_detail) <= 300),
  meeting_url text check (meeting_url ~ '^https://' and char_length(meeting_url) <= 500),
  status public.appointment_status not null default 'scheduled',
  series_id uuid,
  booked_by_client boolean not null default false,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_reason text check (char_length(cancel_reason) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours'),
  -- Keine überlappenden aktiven Termine je Gastgeber (inkl. Puffer)
  constraint appointments_no_overlap exclude using gist (
    host_user_id with =,
    tstzrange(starts_at, blocked_until, '[)') with &&
  ) where (status = 'scheduled')
);
create index appointments_host_idx on public.appointments (host_user_id, starts_at);
create index appointments_client_idx on public.appointments (client_id, starts_at);
create index appointments_org_idx on public.appointments (organization_id, starts_at);
create index appointments_series_idx on public.appointments (series_id) where series_id is not null;
create trigger appointments_touch before update on public.appointments for each row execute function private.touch_updated_at();
create trigger appointments_protect before update on public.appointments for each row
  execute function private.protect_columns('id', 'organization_id', 'created_by', 'created_at', 'booked_by_client');

-- Konsistenz: Gastgeber ist aktives Teammitglied der Organisation; Kunde gehört zur Organisation
create or replace function private.appointment_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organization_members m where m.organization_id = new.organization_id and m.user_id = new.host_user_id
                 and m.status = 'active' and m.role not in ('client', 'prospect')) then
    raise exception 'host_invalid' using errcode = '23514';
  end if;
  if new.client_id is not null and not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  if new.type_id is not null and not exists (select 1 from public.appointment_types t where t.id = new.type_id and t.organization_id = new.organization_id) then
    raise exception 'type_org_mismatch' using errcode = '23514';
  end if;
  new.blocked_until := new.ends_at + make_interval(mins => new.buffer_min);
  if new.status = 'cancelled' and (tg_op = 'INSERT' or old.status <> 'cancelled') then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    new.cancelled_by := coalesce(new.cancelled_by, auth.uid());
  end if;
  return new;
end $$;
create trigger appointments_consistency before insert or update on public.appointments for each row execute function private.appointment_consistency();

create or replace function private.availability_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organization_members m where m.organization_id = new.organization_id and m.user_id = new.user_id
                 and m.status = 'active' and m.role not in ('client', 'prospect')) then
    raise exception 'host_invalid' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger availability_rules_consistency before insert or update on public.availability_rules for each row execute function private.availability_consistency();
create trigger availability_exceptions_consistency before insert or update on public.availability_exceptions for each row execute function private.availability_consistency();

-- Wer darf Termine eines Teammitglieds verwalten: das Mitglied selbst (calendar.manage) oder Organisationsverwaltung
create or replace function private.can_manage_calendar_of(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_permission(p_org, 'calendar.manage')
     and (p_user = (select auth.uid()) or private.has_permission(p_org, 'organization.manage'));
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.appointment_types enable row level security;
alter table public.availability_rules enable row level security;
alter table public.availability_exceptions enable row level security;
alter table public.appointments enable row level security;

create policy appointment_types_select on public.appointment_types for select to authenticated using (
  private.is_org_staff(organization_id)
  or (private.is_org_member(organization_id) and client_bookable and archived_at is null)
);
create policy appointment_types_write on public.appointment_types for all to authenticated
  using (private.has_permission(organization_id, 'calendar.manage'))
  with check (private.has_permission(organization_id, 'calendar.manage'));

create policy availability_rules_select on public.availability_rules for select to authenticated using (private.is_org_staff(organization_id));
create policy availability_rules_write on public.availability_rules for all to authenticated
  using (private.can_manage_calendar_of(organization_id, user_id))
  with check (private.can_manage_calendar_of(organization_id, user_id));
create policy availability_exceptions_select on public.availability_exceptions for select to authenticated using (private.is_org_staff(organization_id));
create policy availability_exceptions_write on public.availability_exceptions for all to authenticated
  using (private.can_manage_calendar_of(organization_id, user_id))
  with check (private.can_manage_calendar_of(organization_id, user_id));

-- Lesen: Gastgeber; Team mit Kalenderrecht (Kundentermine nur mit Kundenzugriff); Kunde eigene Termine
create policy appointments_select on public.appointments for select to authenticated using (
  (host_user_id = (select auth.uid()) and private.is_org_staff(organization_id))
  or (private.has_permission(organization_id, 'calendar.manage') and (client_id is null or private.can_staff_access_client(client_id)))
  or (client_id is not null and private.is_own_client(client_id))
);
create policy appointments_insert on public.appointments for insert to authenticated with check (
  private.can_manage_calendar_of(organization_id, host_user_id)
  and (client_id is null or private.can_staff_access_client(client_id))
  and not booked_by_client
);
create policy appointments_update on public.appointments for update to authenticated
  using (private.can_manage_calendar_of(organization_id, host_user_id) and (client_id is null or private.can_staff_access_client(client_id)))
  with check (private.can_manage_calendar_of(organization_id, host_user_id) and (client_id is null or private.can_staff_access_client(client_id)));
create policy appointments_delete on public.appointments for delete to authenticated using (
  private.can_manage_calendar_of(organization_id, host_user_id) and status = 'cancelled'
);

-- ---------------------------------------------------------------------
-- Freie Zeitfenster und Kundenbuchung
-- ---------------------------------------------------------------------

-- Für Kunden buchbare Gastgeber: zugewiesene Coaches mit Kalenderrecht
create or replace function public.bookable_hosts()
returns table (user_id uuid, display_name text) language sql stable security definer set search_path = '' as $$
  select distinct m.user_id, coalesce(nullif(p.display_name, ''), nullif(p.full_name, ''), 'Coach')
  from public.clients c
  join public.coach_client_assignments a on a.client_id = c.id
  join public.organization_members m on m.id = a.member_id and m.status = 'active'
  left join public.profiles p on p.id = m.user_id
  where c.user_id = (select auth.uid()) and private.is_own_client(c.id)
    and private.user_has_permission(c.organization_id, m.user_id, 'calendar.manage');
$$;

create or replace function private.free_slots(p_type uuid, p_host uuid, p_from date, p_to date, p_ignore uuid default null)
returns table (starts_at timestamptz, ends_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
declare
  v_type public.appointment_types;
  v_tz text;
  v_day date;
  v_rule public.availability_rules;
  v_slot timestamptz;
  v_end timestamptz;
  v_rule_end timestamptz;
  v_earliest timestamptz;
  v_latest timestamptz;
begin
  select * into v_type from public.appointment_types where id = p_type and archived_at is null;
  if v_type.id is null then return; end if;
  select timezone into v_tz from public.organizations where id = v_type.organization_id;
  v_earliest := now() + make_interval(hours => v_type.min_notice_hours);
  v_latest := now() + make_interval(days => v_type.max_days_ahead);
  if p_to - p_from > 62 then p_to := p_from + 62; end if;
  v_day := p_from;
  while v_day <= p_to loop
    for v_rule in select * from public.availability_rules r
                  where r.organization_id = v_type.organization_id and r.user_id = p_host
                    and r.weekday = extract(isodow from v_day)::int - 1
                  order by r.start_time loop
      v_slot := (v_day + v_rule.start_time) at time zone v_tz;
      v_rule_end := (v_day + v_rule.end_time) at time zone v_tz;
      while v_slot + make_interval(mins => v_type.duration_min) <= v_rule_end loop
        v_end := v_slot + make_interval(mins => v_type.duration_min);
        if v_slot >= v_earliest and v_slot <= v_latest
           and not exists (
             select 1 from public.appointments a
             where a.host_user_id = p_host and a.status = 'scheduled' and a.id is distinct from p_ignore
               and tstzrange(a.starts_at, a.blocked_until, '[)')
                   && tstzrange(v_slot, v_end + make_interval(mins => v_type.buffer_min), '[)'))
           and not exists (
             select 1 from public.availability_exceptions e
             where e.user_id = p_host and e.organization_id = v_type.organization_id
               and tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(v_slot, v_end, '[)')) then
          starts_at := v_slot;
          ends_at := v_end;
          return next;
        end if;
        v_slot := v_end;
      end loop;
    end loop;
    v_day := v_day + 1;
  end loop;
end $$;

-- Freie Zeitfenster: Team (Kalenderrecht) für beliebige Gastgeber der Org, Kunden nur für buchbare Gastgeber
create or replace function public.available_slots(p_type uuid, p_host uuid, p_from date, p_to date)
returns table (starts_at timestamptz, ends_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.appointment_types where id = p_type;
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (
    private.has_permission(v_org, 'calendar.manage')
    or (exists (select 1 from public.appointment_types t where t.id = p_type and t.client_bookable)
        and exists (select 1 from public.bookable_hosts() h where h.user_id = p_host))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from private.free_slots(p_type, p_host, p_from, p_to);
end $$;

create or replace function public.book_appointment(p_type uuid, p_host uuid, p_start timestamptz, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_type public.appointment_types;
  v_client uuid;
  v_id uuid := gen_random_uuid();
begin
  select * into v_type from public.appointment_types where id = p_type and archived_at is null and client_bookable;
  if v_type.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select c.id into v_client from public.clients c where c.organization_id = v_type.organization_id and c.user_id = auth.uid() and private.is_own_client(c.id);
  if v_client is null or not exists (select 1 from public.bookable_hosts() h where h.user_id = p_host) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from private.free_slots(p_type, p_host, (p_start at time zone 'UTC')::date - 1, (p_start at time zone 'UTC')::date + 1) s
                 where s.starts_at = p_start) then
    raise exception 'slot_unavailable' using errcode = '23P01';
  end if;
  insert into public.appointments (id, organization_id, type_id, kind, title, description, host_user_id, client_id, starts_at, ends_at,
                                   buffer_min, location, location_detail, booked_by_client, created_by)
  values (v_id, v_type.organization_id, v_type.id, v_type.kind, v_type.name, nullif(btrim(coalesce(p_note, '')), ''), p_host, v_client,
          p_start, p_start + make_interval(mins => v_type.duration_min), v_type.buffer_min, v_type.location, v_type.location_detail, true, auth.uid());
  return v_id;
exception when exclusion_violation then
  raise exception 'slot_unavailable' using errcode = '23P01';
end $$;

-- Kunde sagt ab: bis zur Absagefrist des Termintyps (bei Terminen ohne Typ: 24 h)
create or replace function public.client_cancel_appointment(p_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
  v_notice int;
begin
  select * into v_appt from public.appointments where id = p_id;
  if v_appt.id is null or v_appt.client_id is null or not private.is_own_client(v_appt.client_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_appt.status <> 'scheduled' then raise exception 'not_scheduled' using errcode = '22023'; end if;
  select coalesce((select cancel_notice_hours from public.appointment_types where id = v_appt.type_id), 24) into v_notice;
  if v_appt.starts_at < now() + make_interval(hours => v_notice) then raise exception 'cancel_window_closed' using errcode = '42501'; end if;
  update public.appointments set status = 'cancelled', cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''), cancelled_by = auth.uid(), cancelled_at = now()
  where id = p_id;
end $$;

-- Kunde verschiebt: gleiche Frist, neues freies Zeitfenster beim selben Gastgeber und Termintyp
create or replace function public.client_reschedule_appointment(p_id uuid, p_start timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_appt public.appointments;
  v_type public.appointment_types;
begin
  select * into v_appt from public.appointments where id = p_id;
  if v_appt.id is null or v_appt.client_id is null or not private.is_own_client(v_appt.client_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_appt.status <> 'scheduled' or v_appt.type_id is null then raise exception 'not_reschedulable' using errcode = '22023'; end if;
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

revoke execute on function public.bookable_hosts() from anon, public;
revoke execute on function public.available_slots(uuid, uuid, date, date) from anon, public;
revoke execute on function public.book_appointment(uuid, uuid, timestamptz, text) from anon, public;
revoke execute on function public.client_cancel_appointment(uuid, text) from anon, public;
revoke execute on function public.client_reschedule_appointment(uuid, timestamptz) from anon, public;
grant execute on function public.bookable_hosts() to authenticated;
grant execute on function public.available_slots(uuid, uuid, date, date) to authenticated;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, text) to authenticated;
grant execute on function public.client_cancel_appointment(uuid, text) to authenticated;
grant execute on function public.client_reschedule_appointment(uuid, timestamptz) to authenticated;

grant execute on all functions in schema private to authenticated;
