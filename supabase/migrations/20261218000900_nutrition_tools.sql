-- =====================================================================
-- Ernährungs-Werkzeuge (Runde 2, ohne laufende Kosten) für Kunden und Selbst-Tracker:
--   * pantry_items: Vorrats-Inventar (was ist zu Hause, Mindesthaltbarkeit). Höchstens 200 je Kunde.
--   * craving_logs: Heißhunger-SOS (Stärke vorher/nachher, Art, Ausgang). Daraus erkennt die App Muster.
-- Der Kunde pflegt alles selbst, der Coach sieht es (wie Tagesdaten).
-- =====================================================================

create table public.pantry_items (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  quantity numeric(7, 1) check (quantity > 0 and quantity <= 100000),
  unit text check (char_length(unit) <= 12),
  best_before date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pantry_items_client_idx on public.pantry_items (client_id, best_before);
create trigger pantry_items_touch before update on public.pantry_items for each row execute function private.touch_updated_at();
create trigger pantry_items_client_org before insert on public.pantry_items for each row execute function private.check_client_org();
create trigger pantry_items_protect before update on public.pantry_items for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_at');

create or replace function private.pantry_items_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.pantry_items where client_id = new.client_id) >= 200 then
    raise exception 'pantry_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger pantry_items_limit before insert on public.pantry_items for each row execute function private.pantry_items_limit();

alter table public.pantry_items enable row level security;
create policy pantry_items_select on public.pantry_items for select to authenticated using (private.can_view_daily(client_id));
create policy pantry_items_write on public.pantry_items for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.craving_logs (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  logged_at timestamptz not null default now(),
  kind text not null check (kind in ('sweet', 'salty', 'fatty', 'other')),
  intensity smallint not null check (intensity between 1 and 10),
  after_intensity smallint check (after_intensity between 1 and 10),
  outcome text check (outcome in ('passed', 'swapped', 'ate')),
  updated_at timestamptz not null default now()
);
create index craving_logs_client_idx on public.craving_logs (client_id, logged_at desc);
create trigger craving_logs_touch before update on public.craving_logs for each row execute function private.touch_updated_at();
create trigger craving_logs_client_org before insert on public.craving_logs for each row execute function private.check_client_org();
create trigger craving_logs_protect before update on public.craving_logs for each row
  execute function private.protect_columns('organization_id', 'client_id', 'logged_at');
alter table public.craving_logs enable row level security;
create policy craving_logs_select on public.craving_logs for select to authenticated using (private.can_view_daily(client_id));
create policy craving_logs_write on public.craving_logs for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
