-- =====================================================================
-- Alltag (Runde 2, ohne laufende Kosten) für Kunden und Selbst-Tracker:
--   * move_snack_settings: Bewegungs-Snacks (M10), Erinnerung im Takt während der Arbeitszeit. Nur der Kunde selbst.
--   * self_experiments: Selbstversuch (M1), eine Änderung über 7–28 Tage gegen die Tage davor vergleichen.
--     Höchstens 20 je Kunde, der Coach liest mit (wie Tagesdaten).
-- =====================================================================

create table public.move_snack_settings (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  enabled boolean not null default true,
  from_hour smallint not null default 9 check (from_hour between 5 and 22),
  to_hour smallint not null default 17 check (to_hour between 6 and 23),
  every_min smallint not null default 60 check (every_min in (45, 60, 90, 120)),
  weekdays_only boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_hour > from_hour)
);
create trigger move_snack_settings_touch before update on public.move_snack_settings for each row execute function private.touch_updated_at();
create trigger move_snack_settings_client_org before insert on public.move_snack_settings for each row execute function private.check_client_org();
create trigger move_snack_settings_protect before update on public.move_snack_settings for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_at');
alter table public.move_snack_settings enable row level security;
create policy move_snack_settings_own on public.move_snack_settings for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.self_experiments (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  change_text text check (char_length(change_text) <= 300),
  metric text not null check (metric in ('mood', 'energy', 'sleep', 'sleepMin', 'kcal', 'protein', 'volume', 'waterMl', 'weight')),
  start_date date not null,
  days smallint not null check (days in (7, 14, 21, 28)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index self_experiments_client_idx on public.self_experiments (client_id, start_date desc);
create trigger self_experiments_touch before update on public.self_experiments for each row execute function private.touch_updated_at();
create trigger self_experiments_client_org before insert on public.self_experiments for each row execute function private.check_client_org();
create trigger self_experiments_protect before update on public.self_experiments for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_at');

create or replace function private.self_experiments_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.self_experiments where client_id = new.client_id) >= 20 then
    raise exception 'experiment_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger self_experiments_limit before insert on public.self_experiments for each row execute function private.self_experiments_limit();

alter table public.self_experiments enable row level security;
create policy self_experiments_select on public.self_experiments for select to authenticated using (private.can_view_daily(client_id));
create policy self_experiments_write on public.self_experiments for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
