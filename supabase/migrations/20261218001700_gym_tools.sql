-- =====================================================================
-- Runde 3 (ohne laufende Kosten), Paket Training:
--   * machine_settings: Geräte-Gedächtnis. Sitzhöhe, Pin, Griff usw. je Übung
--     und Studio, damit die Einstellung beim nächsten Training direkt dasteht.
--   * client_rewards: selbst gesetzte Belohnungen („Nach 20 Trainings neue Schuhe“).
--     Der Fortschritt wird aus vorhandenen Daten berechnet (Trainings, Minuten,
--     Lauf-Kilometer, Check-ins), es wird nichts doppelt gespeichert.
-- Der Kunde pflegt beides selbst, der Coach darf mitlesen (wie Tagesdaten).
-- =====================================================================

create table public.machine_settings (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  gym text not null default '' check (char_length(gym) <= 40),
  settings text not null check (char_length(settings) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, exercise_id, gym)
);
create index machine_settings_client_idx on public.machine_settings (client_id, exercise_id);
create trigger machine_settings_touch before update on public.machine_settings for each row execute function private.touch_updated_at();
create trigger machine_settings_client_org before insert on public.machine_settings for each row execute function private.check_client_org();
create trigger machine_settings_protect before update on public.machine_settings for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'exercise_id', 'created_at');

create or replace function private.machine_settings_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.machine_settings where client_id = new.client_id) >= 300 then
    raise exception 'machine_settings_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger machine_settings_limit before insert on public.machine_settings for each row execute function private.machine_settings_limit();

alter table public.machine_settings enable row level security;
create policy machine_settings_select on public.machine_settings for select to authenticated using (private.can_view_daily(client_id));
create policy machine_settings_write on public.machine_settings for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.client_rewards (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  metric text not null check (metric in ('workouts', 'training_minutes', 'run_km', 'checkins')),
  target int not null check (target between 1 and 100000),
  starts_on date not null default current_date,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_rewards_client_idx on public.client_rewards (client_id, created_at);
create trigger client_rewards_touch before update on public.client_rewards for each row execute function private.touch_updated_at();
create trigger client_rewards_client_org before insert on public.client_rewards for each row execute function private.check_client_org();
create trigger client_rewards_protect before update on public.client_rewards for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

create or replace function private.client_rewards_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.client_rewards where client_id = new.client_id and claimed_at is null) >= 10 then
    raise exception 'reward_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger client_rewards_limit before insert on public.client_rewards for each row execute function private.client_rewards_limit();

alter table public.client_rewards enable row level security;
create policy client_rewards_select on public.client_rewards for select to authenticated using (private.can_view_daily(client_id));
create policy client_rewards_write on public.client_rewards for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
