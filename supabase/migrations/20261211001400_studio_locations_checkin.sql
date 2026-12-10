-- Erweiterung Paket 7d: Studio- und Multi-Standort-Verwaltung (§29) und QR-Check-in (§30)
-- Standorte, Räume, standortbezogene Mitarbeiter/Kunden, Gruppenstunden mit Teilnehmerlimit und Warteliste,
-- Buchungen, Anwesenheit, Besuchshistorie. QR-Codes enthalten nur ein kurzlebiges, zufälliges Einmal-Token
-- (keine personenbezogenen Daten); in der Datenbank liegt nur dessen Hash.

insert into public.permissions (key, module, description_de, description_en) values
  ('studio.manage', 'studio', 'Standorte, Räume und Kursplan verwalten', 'Manage locations, rooms and class schedule'),
  ('studio.checkin', 'studio', 'Check-in und Anwesenheit erfassen', 'Record check-ins and attendance')
on conflict (key) do nothing;
insert into public.role_permissions (role, permission_key) values
  ('coach', 'studio.manage'), ('coach', 'studio.checkin'), ('assistant_coach', 'studio.checkin')
on conflict do nothing;

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address text check (char_length(address) <= 300),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);
create trigger locations_touch before update on public.locations for each row execute function private.touch_updated_at();
create trigger locations_protect before update on public.locations for each row execute function private.protect_columns('id', 'organization_id', 'created_at');

create table public.location_rooms (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  capacity int check (capacity between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (location_id, name)
);

-- Standortbezogene Mitarbeiter (ohne Eintrag: Zugriff auf alle Standorte)
create table public.location_staff (
  location_id uuid not null references public.locations (id) on delete cascade,
  member_id uuid not null references public.organization_members (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  primary key (location_id, member_id)
);

-- Standortbezogene Kunden
alter table public.clients add column home_location_id uuid references public.locations (id) on delete set null;

create table public.studio_classes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  room_id uuid references public.location_rooms (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  trainer_user_id uuid references auth.users (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int not null check (capacity between 1 and 500),
  waitlist boolean not null default true,
  cancel_hours int not null default 2 check (cancel_hours between 0 and 168),
  series_id uuid,
  cancelled_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
create index studio_classes_org_idx on public.studio_classes (organization_id, starts_at);
create index studio_classes_location_idx on public.studio_classes (location_id, starts_at);
create trigger studio_classes_touch before update on public.studio_classes for each row execute function private.touch_updated_at();
create trigger studio_classes_protect before update on public.studio_classes for each row
  execute function private.protect_columns('id', 'organization_id', 'created_by', 'created_at');

create table public.class_bookings (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.studio_classes (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  status text not null check (status in ('booked', 'waitlist', 'cancelled', 'attended', 'no_show')),
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, client_id)
);
create index class_bookings_client_idx on public.class_bookings (client_id, created_at desc);
create trigger class_bookings_touch before update on public.class_bookings for each row execute function private.touch_updated_at();

create table public.studio_visits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  location_id uuid references public.locations (id) on delete set null,
  client_id uuid not null references public.clients (id) on delete cascade,
  class_id uuid references public.studio_classes (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  method text not null check (method in ('qr', 'manual')),
  checked_in_by uuid references auth.users (id) on delete set null,
  checked_in_at timestamptz not null default now()
);
create index studio_visits_org_idx on public.studio_visits (organization_id, checked_in_at desc);
create index studio_visits_client_idx on public.studio_visits (client_id, checked_in_at desc);

-- Kurzlebige Check-in-Tokens (nur Hash gespeichert, einmalig verwendbar)
create table public.checkin_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index checkin_tokens_client_idx on public.checkin_tokens (client_id, created_at desc);

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
-- Darf der angemeldete Mitarbeiter an diesem Standort arbeiten? (ohne Zuordnung: alle Standorte)
create or replace function private.can_work_at(p_location uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.locations l
    join public.organization_members m on m.organization_id = l.organization_id and m.user_id = (select auth.uid()) and m.status = 'active'
      and m.role not in ('client', 'prospect')
    where l.id = p_location and (
      m.role = 'owner'
      or not exists (select 1 from public.location_staff s where s.member_id = m.id)
      or exists (select 1 from public.location_staff s where s.member_id = m.id and s.location_id = l.id)
    )
  );
$$;

create or replace function private.studio_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'location_rooms' then
    if (select organization_id from public.locations where id = new.location_id) is distinct from new.organization_id then
      raise exception 'location_mismatch' using errcode = '23514';
    end if;
  elsif tg_table_name = 'studio_classes' then
    if (select organization_id from public.locations where id = new.location_id) is distinct from new.organization_id then
      raise exception 'location_mismatch' using errcode = '23514';
    end if;
    if new.room_id is not null and (select location_id from public.location_rooms where id = new.room_id) is distinct from new.location_id then
      raise exception 'room_mismatch' using errcode = '23514';
    end if;
    if new.trainer_user_id is not null and not exists (
        select 1 from public.organization_members m where m.organization_id = new.organization_id and m.user_id = new.trainer_user_id
          and m.status = 'active' and m.role not in ('client', 'prospect')) then
      raise exception 'trainer_mismatch' using errcode = '23514';
    end if;
    if new.room_id is not null and new.capacity > coalesce((select capacity from public.location_rooms where id = new.room_id), new.capacity) then
      raise exception 'room_capacity' using errcode = '22023';
    end if;
    if new.cancelled_at is null then
      if new.room_id is not null and exists (
          select 1 from public.studio_classes c where c.id <> new.id and c.room_id = new.room_id and c.cancelled_at is null
            and tstzrange(c.starts_at, c.ends_at) && tstzrange(new.starts_at, new.ends_at)) then
        raise exception 'room_conflict' using errcode = '23P01';
      end if;
      if new.trainer_user_id is not null and exists (
          select 1 from public.studio_classes c where c.id <> new.id and c.trainer_user_id = new.trainer_user_id and c.cancelled_at is null
            and tstzrange(c.starts_at, c.ends_at) && tstzrange(new.starts_at, new.ends_at)) then
        raise exception 'trainer_conflict' using errcode = '23P01';
      end if;
    end if;
    if tg_op = 'INSERT' and coalesce(auth.role(), '') = 'authenticated' then new.created_by := auth.uid(); end if;
  end if;
  return new;
end $$;
create trigger location_rooms_guard before insert or update on public.location_rooms for each row execute function private.studio_guard();
create or replace function private.location_staff_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.locations where id = new.location_id) is distinct from new.organization_id
     or (select organization_id from public.organization_members where id = new.member_id) is distinct from new.organization_id then
    raise exception 'location_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger location_staff_guard before insert or update on public.location_staff for each row execute function private.location_staff_guard();
create trigger studio_classes_guard before insert or update on public.studio_classes for each row execute function private.studio_guard();

create or replace function private.client_location_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.home_location_id is not null and (select organization_id from public.locations where id = new.home_location_id) is distinct from new.organization_id then
    raise exception 'location_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger clients_location_guard before insert or update of home_location_id on public.clients for each row execute function private.client_location_guard();

-- Kurs abgesagt: Teilnehmende informieren
create or replace function private.studio_class_cancelled()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.cancelled_at is not null and old.cancelled_at is null then
    perform private.notify(c.user_id, new.organization_id, 'appointment', 'client.class_cancelled',
      jsonb_build_object('title', new.title, 'date', to_char(new.starts_at at time zone private.org_tz(new.organization_id), 'DD.MM.YYYY HH24:MI')),
      '/kunde/studio', 'class-cancel:' || new.id || ':' || c.id)
    from public.class_bookings b join public.clients c on c.id = b.client_id
    where b.class_id = new.id and b.status in ('booked', 'waitlist') and c.user_id is not null;
  end if;
  return null;
end $$;
create trigger studio_classes_cancelled after update of cancelled_at on public.studio_classes for each row execute function private.studio_class_cancelled();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.locations enable row level security;
alter table public.location_rooms enable row level security;
alter table public.location_staff enable row level security;
alter table public.studio_classes enable row level security;
alter table public.class_bookings enable row level security;
alter table public.studio_visits enable row level security;
alter table public.checkin_tokens enable row level security;

-- Standorte und Räume: Team und Kunden der Organisation sehen sie (Kursplan); Verwaltung mit studio.manage
create policy locations_select on public.locations for select to authenticated using (private.is_org_member(organization_id));
create policy locations_write on public.locations for all to authenticated
  using (private.has_permission(organization_id, 'studio.manage')) with check (private.has_permission(organization_id, 'studio.manage'));
create policy location_rooms_select on public.location_rooms for select to authenticated using (private.is_org_member(organization_id));
create policy location_rooms_write on public.location_rooms for all to authenticated
  using (private.has_permission(organization_id, 'studio.manage')) with check (private.has_permission(organization_id, 'studio.manage'));
create policy location_staff_select on public.location_staff for select to authenticated using (private.is_org_staff(organization_id));
create policy location_staff_write on public.location_staff for all to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));

-- Kursplan: Team sieht alles; Kunden sehen nicht abgesagte Stunden ihrer Organisation
create policy studio_classes_select on public.studio_classes for select to authenticated using (private.is_org_member(organization_id));
create policy studio_classes_write on public.studio_classes for all to authenticated
  using (private.has_permission(organization_id, 'studio.manage') and private.can_work_at(location_id))
  with check (private.has_permission(organization_id, 'studio.manage') and private.can_work_at(location_id));

-- Buchungen: Team mit Standortzugriff und der Kunde selbst lesen; Schreiben nur über RPCs
create policy class_bookings_select on public.class_bookings for select to authenticated using (
  private.is_own_client(client_id)
  or (private.is_org_staff(organization_id) and exists (select 1 from public.studio_classes c where c.id = class_id and private.can_work_at(c.location_id)))
);
create policy studio_visits_select on public.studio_visits for select to authenticated using (
  private.is_own_client(client_id) or (private.is_org_staff(organization_id) and (location_id is null or private.can_work_at(location_id)))
);
-- checkin_tokens: keine Policies → nur über RPCs

-- ---------------------------------------------------------------------
-- Buchen, Stornieren, Warteliste
-- ---------------------------------------------------------------------
create or replace function private.my_client_in(p_org uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c join public.organizations o on o.id = c.organization_id and o.status = 'active'
  where c.organization_id = p_org and c.user_id = (select auth.uid()) and c.status not in ('archived', 'cancelled', 'prospect');
$$;

create or replace function public.book_class(p_class uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.studio_classes; v_client uuid; v_taken int; v_status text; v_existing public.class_bookings;
begin
  select * into v from public.studio_classes where id = p_class for update;
  if v.id is null or v.cancelled_at is not null then raise exception 'not_found' using errcode = 'P0002'; end if;
  v_client := private.my_client_in(v.organization_id);
  if v_client is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v.starts_at <= now() then raise exception 'class_started' using errcode = '22023'; end if;
  if not exists (select 1 from public.locations l where l.id = v.location_id and l.is_active) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select * into v_existing from public.class_bookings where class_id = p_class and client_id = v_client;
  if v_existing.status in ('booked', 'waitlist', 'attended') then return v_existing.status; end if;
  select count(*) into v_taken from public.class_bookings where class_id = p_class and status in ('booked', 'attended');
  if v_taken < v.capacity then v_status := 'booked';
  elsif v.waitlist then v_status := 'waitlist';
  else raise exception 'class_full' using errcode = '54000';
  end if;
  insert into public.class_bookings (class_id, organization_id, client_id, status) values (p_class, v.organization_id, v_client, v_status)
  on conflict (class_id, client_id) do update set status = excluded.status, created_at = now(), checked_in_at = null;
  return v_status;
end $$;

-- Nächste Person der Warteliste nachrücken lassen (in Anmeldereihenfolge)
create or replace function private.promote_waitlist(p_class uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.studio_classes; v_next public.class_bookings;
begin
  select * into v from public.studio_classes where id = p_class;
  if v.cancelled_at is not null or v.starts_at <= now() then return; end if;
  if (select count(*) from public.class_bookings where class_id = p_class and status in ('booked', 'attended')) >= v.capacity then return; end if;
  select * into v_next from public.class_bookings where class_id = p_class and status = 'waitlist' order by created_at limit 1 for update skip locked;
  if v_next.id is null then return; end if;
  update public.class_bookings set status = 'booked' where id = v_next.id;
  perform private.notify(c.user_id, v.organization_id, 'appointment', 'client.class_promoted',
    jsonb_build_object('title', v.title, 'date', to_char(v.starts_at at time zone private.org_tz(v.organization_id), 'DD.MM.YYYY HH24:MI')),
    '/kunde/studio', 'class-promoted:' || v_next.id)
  from public.clients c where c.id = v_next.client_id and c.user_id is not null;
end $$;

create or replace function public.cancel_class_booking(p_class uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.studio_classes; v_client uuid; v_b public.class_bookings;
begin
  select * into v from public.studio_classes where id = p_class;
  v_client := private.my_client_in(v.organization_id);
  select * into v_b from public.class_bookings where class_id = p_class and client_id = v_client;
  if v_b.id is null or v_b.status not in ('booked', 'waitlist') then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_b.status = 'booked' and v.starts_at - make_interval(hours => v.cancel_hours) < now() then raise exception 'cancel_deadline' using errcode = '22023'; end if;
  update public.class_bookings set status = 'cancelled' where id = v_b.id;
  perform private.promote_waitlist(p_class);
end $$;

-- Team: Teilnehmende verwalten (hinzufügen, Anwesenheit, nicht erschienen, entfernen)
create or replace function public.staff_set_booking(p_class uuid, p_client uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.studio_classes;
begin
  select * into v from public.studio_classes where id = p_class;
  if v.id is null or not private.has_permission(v.organization_id, 'studio.checkin') or not private.can_work_at(v.location_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('booked', 'attended', 'no_show', 'cancelled') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if (select organization_id from public.clients where id = p_client) is distinct from v.organization_id then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status = 'booked' and not exists (select 1 from public.class_bookings where class_id = p_class and client_id = p_client and status in ('booked', 'attended'))
     and (select count(*) from public.class_bookings where class_id = p_class and status in ('booked', 'attended')) >= v.capacity then
    raise exception 'class_full' using errcode = '54000';
  end if;
  insert into public.class_bookings (class_id, organization_id, client_id, status, checked_in_at)
  values (p_class, v.organization_id, p_client, p_status, case when p_status = 'attended' then now() end)
  on conflict (class_id, client_id) do update set status = excluded.status,
    checked_in_at = case when excluded.status = 'attended' then coalesce(public.class_bookings.checked_in_at, now()) else null end;
  if p_status = 'attended' and not exists (select 1 from public.studio_visits where class_id = p_class and client_id = p_client) then
    insert into public.studio_visits (organization_id, location_id, client_id, class_id, method, checked_in_by)
    values (v.organization_id, v.location_id, p_client, p_class, 'manual', auth.uid());
  end if;
  if p_status = 'cancelled' then perform private.promote_waitlist(p_class); end if;
end $$;

-- ---------------------------------------------------------------------
-- QR-Check-in
-- ---------------------------------------------------------------------
-- Kunde erzeugt ein Einmal-Token (gültig 120 s). Der Server erzeugt das Token, übergibt nur den Hash.
create or replace function public.create_checkin_token(p_org uuid, p_hash text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_exp timestamptz := now() + interval '120 seconds';
begin
  v_client := private.my_client_in(p_org);
  if v_client is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from public.checkin_tokens where client_id = v_client and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  delete from public.checkin_tokens where client_id = v_client and (expires_at < now() - interval '1 day' or used_at is not null);
  insert into public.checkin_tokens (token_hash, organization_id, client_id, expires_at) values (p_hash, p_org, v_client, v_exp);
  return v_exp;
end $$;

-- Team scannt: Token prüfen (gültig, unbenutzt, gleiche Organisation), Berechtigung prüfen, Besuch/Anwesenheit erfassen
create or replace function public.studio_check_in(p_hash text, p_location uuid, p_class uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_t public.checkin_tokens; v_loc public.locations; v_class public.studio_classes; v_client public.clients; v_b public.class_bookings; v_status text := 'visit';
  v_appt uuid;
begin
  select * into v_loc from public.locations where id = p_location;
  if v_loc.id is null or not private.has_permission(v_loc.organization_id, 'studio.checkin') or not private.can_work_at(p_location) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_t from public.checkin_tokens where token_hash = p_hash for update;
  if v_t.token_hash is null or v_t.organization_id <> v_loc.organization_id then raise exception 'token_invalid' using errcode = '22023'; end if;
  if v_t.used_at is not null then raise exception 'token_used' using errcode = '22023'; end if;
  if v_t.expires_at < now() then raise exception 'token_expired' using errcode = '22023'; end if;
  update public.checkin_tokens set used_at = now() where token_hash = p_hash;
  select * into v_client from public.clients where id = v_t.client_id;
  if v_client.status in ('archived', 'cancelled', 'prospect') or not v_loc.is_active then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_class is not null then
    select * into v_class from public.studio_classes where id = p_class and location_id = p_location and cancelled_at is null;
    if v_class.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
    select * into v_b from public.class_bookings where class_id = p_class and client_id = v_client.id;
    if v_b.id is null or v_b.status not in ('booked', 'attended') then raise exception 'not_booked' using errcode = '42501'; end if;
    if v_class.starts_at > now() + interval '2 hours' or v_class.ends_at < now() - interval '1 hour' then raise exception 'not_today' using errcode = '22023'; end if;
    update public.class_bookings set status = 'attended', checked_in_at = coalesce(checked_in_at, now()) where id = v_b.id;
    v_status := 'class';
  else
    -- Termin-Check-in: heutiger Termin des Kunden (falls vorhanden) wird verknüpft
    select a.id into v_appt from public.appointments a where a.client_id = v_client.id and a.status = 'scheduled'
      and a.starts_at between now() - interval '1 hour' and now() + interval '2 hours' order by a.starts_at limit 1;
    if v_appt is not null then v_status := 'appointment'; end if;
  end if;
  insert into public.studio_visits (organization_id, location_id, client_id, class_id, appointment_id, method, checked_in_by)
  values (v_loc.organization_id, p_location, v_client.id, p_class, v_appt, 'qr', auth.uid());
  return jsonb_build_object('client_id', v_client.id, 'name', btrim(v_client.first_name || ' ' || coalesce(v_client.last_name, '')), 'kind', v_status);
end $$;

-- Standortstatistik (letzte N Tage)
create or replace function public.studio_stats(p_org uuid, p_days int default 30)
returns table (location_id uuid, location_name text, visits bigint, unique_clients bigint, classes bigint, booked bigint, attended bigint, no_show bigint)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name,
    (select count(*) from public.studio_visits v where v.location_id = l.id and v.checked_in_at > now() - make_interval(days => p_days)),
    (select count(distinct v.client_id) from public.studio_visits v where v.location_id = l.id and v.checked_in_at > now() - make_interval(days => p_days)),
    (select count(*) from public.studio_classes c where c.location_id = l.id and c.cancelled_at is null and c.starts_at between now() - make_interval(days => p_days) and now()),
    (select count(*) from public.class_bookings b join public.studio_classes c on c.id = b.class_id where c.location_id = l.id and c.cancelled_at is null
       and c.starts_at between now() - make_interval(days => p_days) and now() and b.status in ('booked', 'attended', 'no_show')),
    (select count(*) from public.class_bookings b join public.studio_classes c on c.id = b.class_id where c.location_id = l.id
       and c.starts_at between now() - make_interval(days => p_days) and now() and b.status = 'attended'),
    (select count(*) from public.class_bookings b join public.studio_classes c on c.id = b.class_id where c.location_id = l.id
       and c.starts_at between now() - make_interval(days => p_days) and now() and b.status = 'no_show')
  from public.locations l
  where l.organization_id = p_org and private.has_permission(p_org, 'reports.view') and private.can_work_at(l.id) and p_days between 1 and 366
  order by l.name;
$$;

-- Belegte Plätze je Stunde (Kunden sehen keine fremden Buchungen, nur die Zahl)
create or replace function public.class_spots(p_classes uuid[])
returns table (class_id uuid, taken bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, (select count(*) from public.class_bookings b where b.class_id = c.id and b.status in ('booked', 'attended'))
  from public.studio_classes c
  where c.id = any(p_classes[1:200]) and private.is_org_member(c.organization_id);
$$;
grant execute on function public.class_spots(uuid[]) to authenticated;

grant execute on function public.book_class(uuid), public.cancel_class_booking(uuid), public.staff_set_booking(uuid, uuid, text),
  public.create_checkin_token(uuid, text), public.studio_check_in(text, uuid, uuid), public.studio_stats(uuid, int) to authenticated;

grant select, insert, update, delete on public.locations, public.location_rooms, public.location_staff, public.studio_classes to authenticated;
grant select on public.class_bookings, public.studio_visits to authenticated;
grant all on public.locations, public.location_rooms, public.location_staff, public.studio_classes, public.class_bookings, public.studio_visits, public.checkin_tokens to service_role;
