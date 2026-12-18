-- =====================================================================
-- Trainings-Kompass (Runde 2, ohne laufende Kosten) für Kunden und Selbst-Tracker:
--   * soreness_logs: Muskelkater je Tag und Muskelgruppe (1 leicht – 3 stark).
--     Daraus lernt die App, welche Übungen wie stark treffen (M6).
--   * strength_targets: Kraftziel je Übung (geschätztes 1RM), für die Rekord-Prognose (M7).
--   * body_limits: Beschwerde-Bereiche (Reha-Modus). Training und Plan-Editor warnen
--     bei Übungen, die diese Bereiche belasten. Kein medizinischer Befund.
-- Der Kunde pflegt alles selbst, der Coach sieht es (wie Tagesdaten).
-- =====================================================================

create table public.soreness_logs (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  log_date date not null,
  -- {"chest":2,"quadriceps":3}: Muskelgruppe -> Stärke 1..3
  levels jsonb not null default '{}'::jsonb check (jsonb_typeof(levels) = 'object' and pg_column_size(levels) < 1000),
  updated_at timestamptz not null default now(),
  primary key (client_id, log_date)
);
create trigger soreness_logs_touch before update on public.soreness_logs for each row execute function private.touch_updated_at();
create trigger soreness_logs_client_org before insert on public.soreness_logs for each row execute function private.check_client_org();
create trigger soreness_logs_protect before update on public.soreness_logs for each row
  execute function private.protect_columns('organization_id', 'client_id', 'log_date');
alter table public.soreness_logs enable row level security;
create policy soreness_logs_select on public.soreness_logs for select to authenticated using (private.can_view_daily(client_id));
create policy soreness_logs_write on public.soreness_logs for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.strength_targets (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  target_kg numeric(6, 1) not null check (target_kg between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, exercise_id)
);
create trigger strength_targets_touch before update on public.strength_targets for each row execute function private.touch_updated_at();
create trigger strength_targets_client_org before insert on public.strength_targets for each row execute function private.check_client_org();
create trigger strength_targets_protect before update on public.strength_targets for each row
  execute function private.protect_columns('organization_id', 'client_id', 'exercise_id', 'created_at');

create or replace function private.strength_targets_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.strength_targets where client_id = new.client_id) >= 20 then
    raise exception 'strength_target_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger strength_targets_limit before insert on public.strength_targets for each row execute function private.strength_targets_limit();

alter table public.strength_targets enable row level security;
create policy strength_targets_select on public.strength_targets for select to authenticated using (private.can_view_daily(client_id));
create policy strength_targets_write on public.strength_targets for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.body_limits (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid primary key references public.clients (id) on delete cascade,
  areas text[] not null default '{}' check (
    cardinality(areas) <= 8 and areas <@ array['knee', 'shoulder', 'lower_back', 'hip', 'elbow', 'wrist', 'neck', 'ankle']::text[]),
  note text check (char_length(note) <= 300),
  updated_at timestamptz not null default now()
);
create trigger body_limits_touch before update on public.body_limits for each row execute function private.touch_updated_at();
create trigger body_limits_client_org before insert on public.body_limits for each row execute function private.check_client_org();
create trigger body_limits_protect before update on public.body_limits for each row
  execute function private.protect_columns('organization_id', 'client_id');
alter table public.body_limits enable row level security;
create policy body_limits_select on public.body_limits for select to authenticated using (private.can_view_daily(client_id));
create policy body_limits_write on public.body_limits for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
