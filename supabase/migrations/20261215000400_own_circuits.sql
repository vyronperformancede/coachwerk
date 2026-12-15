-- =====================================================================
-- Eigene Zirkel: Kunden und Selbst-Tracker speichern selbst gebaute Zirkel zum Wiederverwenden.
-- Grundsätze:
--   * Ein Zirkel = Name + Einstellungen (wie workout_days.circuits, ein Eintrag mit Schlüssel 'A')
--     + Übungsliste (2–12 Übungen, je Wiederholungen ODER Sekunden).
--   * Anlegen/Ändern/Löschen nur der Kunde selbst; sichtbar für Kunde und Coach (wie Tagesdaten).
--   * Höchstens 30 eigene Zirkel je Kunde.
-- =====================================================================

create or replace function private.valid_own_circuit_exercises(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare e jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 2 and 12 then return false; end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if coalesce(e ->> 'exercise_id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
    if coalesce(jsonb_typeof(e -> 'reps'), 'null') not in ('null', 'number') or coalesce(jsonb_typeof(e -> 'seconds'), 'null') not in ('null', 'number') then return false; end if;
    if (e ->> 'reps') is not null and (e ->> 'reps')::numeric not between 1 and 200 then return false; end if;
    if (e ->> 'seconds') is not null and (e ->> 'seconds')::numeric not between 5 and 600 then return false; end if;
    if (e ->> 'reps') is not null and (e ->> 'seconds') is not null then return false; end if;
    if exists (select 1 from jsonb_object_keys(e) k where k not in ('exercise_id', 'reps', 'seconds')) then return false; end if;
  end loop;
  return true;
end $$;

create table public.client_circuits (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  config jsonb not null check (private.valid_circuits(jsonb_build_array(config)) and config ->> 'key' = 'A'),
  exercises jsonb not null check (private.valid_own_circuit_exercises(exercises)),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_circuits_client on public.client_circuits (client_id, updated_at desc);
create trigger client_circuits_touch before update on public.client_circuits for each row execute function private.touch_updated_at();
create trigger client_circuits_client_org before insert on public.client_circuits for each row execute function private.check_client_org();
create trigger client_circuits_protect before update on public.client_circuits for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_by', 'created_at');

create or replace function private.client_circuits_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.client_circuits where client_id = new.client_id) >= 30 then
    raise exception 'own_circuit_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger client_circuits_limit before insert on public.client_circuits for each row execute function private.client_circuits_limit();

alter table public.client_circuits enable row level security;
create policy client_circuits_select on public.client_circuits for select to authenticated using (private.can_view_daily(client_id));
create policy client_circuits_insert on public.client_circuits for insert to authenticated with check (
  created_by = (select auth.uid()) and private.is_own_client(client_id)
);
create policy client_circuits_update on public.client_circuits for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy client_circuits_delete on public.client_circuits for delete to authenticated using (private.is_own_client(client_id));

grant select, insert, update, delete on public.client_circuits to authenticated;
grant execute on function private.valid_own_circuit_exercises(jsonb) to authenticated, service_role;
