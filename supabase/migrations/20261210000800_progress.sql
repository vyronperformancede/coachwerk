-- Fortschritt: Körpermaße und eigene Messwerte, Ziele, Fortschrittsbilder.
-- Werte sind manuell erfasst oder aus Check-ins übernommen (Quelle wird gespeichert).
-- Keine berechneten physiologischen Werte (z. B. kein geschätzter Körperfettanteil).

-- ---------------------------------------------------------------------
-- Eigene Messwert-Definitionen je Organisation
-- ---------------------------------------------------------------------
create table public.progress_metric_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^c_[a-z0-9_]{1,30}$'),
  label text not null check (char_length(label) between 1 and 80),
  unit text check (char_length(unit) <= 12),
  higher_is_better boolean,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, key)
);

-- ---------------------------------------------------------------------
-- Messwerte
-- ---------------------------------------------------------------------
create table public.body_measurements (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  metric_key text not null check (metric_key ~ '^[a-z0-9_]{1,40}$'),
  measured_on date not null,
  value numeric(12, 3) not null check (value >= 0 and value < 1000000),
  source text not null default 'manual' check (source in ('manual', 'checkin', 'import')),
  -- z. B. Messmethode beim Körperfettanteil ("Caliper", "BIA-Waage")
  source_note text check (char_length(source_note) <= 80),
  checkin_id uuid references public.checkins (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (metric_key <> 'body_fat' or source_note is not null),
  check (metric_key <> 'body_fat' or value <= 100)
);
create index body_measurements_client_metric_idx on public.body_measurements (client_id, metric_key, measured_on);
create unique index body_measurements_checkin_uidx on public.body_measurements (checkin_id, metric_key) where checkin_id is not null;
create trigger body_measurements_client_org before insert on public.body_measurements for each row execute function private.check_client_org();
create trigger body_measurements_protect before update on public.body_measurements for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'source', 'checkin_id', 'created_by', 'created_at');

-- Körpermaße aus eingereichten Check-ins übernehmen (Quelle 'checkin')
create or replace function private.checkin_to_measurements()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'submitted' and new.submitted_at is distinct from old.submitted_at then
    delete from public.body_measurements where checkin_id = new.id;
    insert into public.body_measurements (id, organization_id, client_id, metric_key, measured_on, value, source, checkin_id)
    select gen_random_uuid(), a.organization_id, a.client_id, a.metric_key,
           (new.submitted_at at time zone coalesce((select timezone from public.organizations where id = new.organization_id), 'Europe/Berlin'))::date,
           a.value_number, 'checkin', new.id
    from public.checkin_answers a
    where a.checkin_id = new.id and a.value_number is not null
      and a.metric_key in ('weight', 'waist', 'hip', 'chest', 'arm', 'thigh', 'calf', 'sleep_hours', 'steps');
  end if;
  return new;
end $$;
create trigger checkins_to_measurements after update on public.checkins for each row execute function private.checkin_to_measurements();

-- ---------------------------------------------------------------------
-- Ziele
-- ---------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  metric_key text not null check (metric_key ~ '^[a-z0-9_]{1,40}$'),
  start_value numeric(12, 3),
  target_value numeric(12, 3) not null,
  start_date date not null,
  target_date date,
  note text check (char_length(note) <= 500),
  status text not null default 'active' check (status in ('active', 'achieved', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_date is null or target_date > start_date)
);
create index goals_client_idx on public.goals (client_id, status);
create trigger goals_touch before update on public.goals for each row execute function private.touch_updated_at();
create trigger goals_client_org before insert on public.goals for each row execute function private.check_client_org();
create trigger goals_protect before update on public.goals for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_by', 'created_at');

-- ---------------------------------------------------------------------
-- Fortschrittsbilder
-- ---------------------------------------------------------------------
create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  file_id uuid not null unique references public.files (id) on delete cascade,
  view text not null check (view in ('front', 'side', 'back', 'custom')),
  custom_label text check (char_length(custom_label) <= 40),
  taken_on date not null,
  -- Separate, freiwillige Einwilligung des Kunden zur Veröffentlichung (nur vom Kunden setzbar, jederzeit widerrufbar)
  publication_consent_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index progress_photos_client_idx on public.progress_photos (client_id, taken_on desc);
create trigger progress_photos_client_org before insert on public.progress_photos for each row execute function private.check_client_org();

create or replace function private.progress_photo_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.files f where f.id = new.file_id and f.client_id = new.client_id
                   and f.purpose = 'progress_photo' and f.mime_type like 'image/%' and f.status = 'ready') then
      raise exception 'file_not_allowed' using errcode = '42501';
    end if;
    if new.publication_consent_at is not null and not private.is_own_client(new.client_id) then
      raise exception 'consent_client_only' using errcode = '42501';
    end if;
  elsif new.publication_consent_at is distinct from old.publication_consent_at and not private.is_own_client(new.client_id)
        and coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'consent_client_only' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger progress_photos_guard before insert or update on public.progress_photos for each row execute function private.progress_photo_guard();
create trigger progress_photos_protect before update on public.progress_photos for each row
  execute function private.protect_columns('organization_id', 'client_id', 'file_id', 'created_by', 'created_at');

-- ---------------------------------------------------------------------
-- RLS: Kunde verwaltet eigene Daten; Team mit Kundenzugriff + progress.view liest,
-- Ziele und Messwerte darf das Team mit clients.manage bzw. checkins.manage pflegen.
-- ---------------------------------------------------------------------
alter table public.progress_metric_definitions enable row level security;
alter table public.body_measurements enable row level security;
alter table public.goals enable row level security;
alter table public.progress_photos enable row level security;

create or replace function private.can_read_progress(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_own_client(p_client) or private.can_staff_client_perm(p_client, 'progress.view');
$$;
create or replace function private.can_write_progress(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_own_client(p_client)
      or private.can_staff_client_perm(p_client, 'clients.manage')
      or private.can_staff_client_perm(p_client, 'checkins.manage');
$$;

create policy metric_defs_select on public.progress_metric_definitions for select to authenticated using (private.is_org_member(organization_id));
create policy metric_defs_write on public.progress_metric_definitions for all to authenticated
  using (private.has_permission(organization_id, 'checkins.manage') or private.has_permission(organization_id, 'clients.manage'))
  with check (private.has_permission(organization_id, 'checkins.manage') or private.has_permission(organization_id, 'clients.manage'));

create policy body_measurements_select on public.body_measurements for select to authenticated using (private.can_read_progress(client_id));
create policy body_measurements_insert on public.body_measurements for insert to authenticated with check (
  created_by = (select auth.uid()) and source = 'manual' and checkin_id is null and private.can_write_progress(client_id)
);
create policy body_measurements_update on public.body_measurements for update to authenticated
  using (source = 'manual' and created_by = (select auth.uid()) and private.can_write_progress(client_id))
  with check (private.can_write_progress(client_id));
create policy body_measurements_delete on public.body_measurements for delete to authenticated using (
  source = 'manual' and (created_by = (select auth.uid()) or private.is_own_client(client_id))
);

create policy goals_select on public.goals for select to authenticated using (private.can_read_progress(client_id));
create policy goals_write on public.goals for all to authenticated
  using (private.can_write_progress(client_id))
  with check (private.can_write_progress(client_id));

create policy progress_photos_select on public.progress_photos for select to authenticated using (private.can_read_progress(client_id));
create policy progress_photos_insert on public.progress_photos for insert to authenticated with check (
  created_by = (select auth.uid()) and private.can_write_progress(client_id)
);
create policy progress_photos_update on public.progress_photos for update to authenticated
  using (private.can_write_progress(client_id)) with check (private.can_write_progress(client_id));
create policy progress_photos_delete on public.progress_photos for delete to authenticated using (private.is_own_client(client_id) or created_by = (select auth.uid()));

grant execute on all functions in schema private to authenticated;
