-- =====================================================================
-- Zeitkapsel (N11) und Kleidungs-Ziel (N18) für Kunden und Selbst-Tracker.
--   * Zeitkapsel: Nachricht an das eigene zukünftige Ich, öffnet frühestens 7 Tage,
--     spätestens 1 Jahr später. Privat: nur der Kunde selbst liest und schreibt (auch der Coach nicht).
--   * Kleidungs-Ziel: Kleidungsstück + Umfang (z. B. Taille) mit Start- und Zielwert,
--     Anprobe-Verlauf. Der Kunde pflegt es, der Coach sieht es (wie Tagesdaten).
-- =====================================================================

create table public.time_capsules (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  open_on date not null,
  -- Momentaufnahme beim Versiegeln (z. B. Gewicht), nur Zahlen
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object' and pg_column_size(snapshot) < 2000),
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  check (open_on >= (created_at at time zone 'Europe/Berlin')::date + 7 and open_on <= (created_at at time zone 'Europe/Berlin')::date + 366)
);
create index time_capsules_client on public.time_capsules (client_id, open_on);
create trigger time_capsules_client_org before insert on public.time_capsules for each row execute function private.check_client_org();
create trigger time_capsules_protect before update on public.time_capsules for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'message', 'open_on', 'snapshot', 'created_at');

create or replace function private.time_capsules_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.time_capsules where client_id = new.client_id and opened_at is null) >= 20 then
    raise exception 'time_capsule_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger time_capsules_limit before insert on public.time_capsules for each row execute function private.time_capsules_limit();

-- Öffnen erst ab dem Öffnungstag
create or replace function private.time_capsules_open_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.opened_at is not null and old.opened_at is null and old.open_on > (now() at time zone 'Europe/Berlin')::date then
    raise exception 'time_capsule_sealed' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger time_capsules_open_check before update on public.time_capsules for each row execute function private.time_capsules_open_check();

alter table public.time_capsules enable row level security;
create policy time_capsules_own on public.time_capsules for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.clothing_goals (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  metric_key text not null check (metric_key in ('waist', 'hip', 'chest', 'thigh', 'arm')),
  start_value numeric(6, 1) not null check (start_value between 20 and 300),
  target_value numeric(6, 1) not null check (target_value between 20 and 300),
  -- Anprobe-Verlauf: [{"date":"2026-12-18","fit":"no|tight|fits"}], höchstens 60 Einträge
  fit_log jsonb not null default '[]'::jsonb check (jsonb_typeof(fit_log) = 'array' and jsonb_array_length(fit_log) <= 60),
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_value <> start_value)
);
create index clothing_goals_client on public.clothing_goals (client_id, created_at desc);
create trigger clothing_goals_touch before update on public.clothing_goals for each row execute function private.touch_updated_at();
create trigger clothing_goals_client_org before insert on public.clothing_goals for each row execute function private.check_client_org();
create trigger clothing_goals_protect before update on public.clothing_goals for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

create or replace function private.clothing_goals_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.clothing_goals where client_id = new.client_id and achieved_at is null) >= 5 then
    raise exception 'clothing_goal_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger clothing_goals_limit before insert on public.clothing_goals for each row execute function private.clothing_goals_limit();

alter table public.clothing_goals enable row level security;
create policy clothing_goals_select on public.clothing_goals for select to authenticated using (private.can_view_daily(client_id));
create policy clothing_goals_write on public.clothing_goals for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
