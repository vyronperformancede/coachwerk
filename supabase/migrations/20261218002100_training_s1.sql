-- =====================================================================
-- Runde 4 (ohne laufende Kosten), Paket Training:
--   * training_deloads: Entlastungswoche (Deload) – vom Vorschlag übernommen oder
--     „nicht jetzt“ (dann 14 Tage Ruhe). Aktiv startet der Tracker Plantage leichter.
--   * training_schedules: feste Trainingszeiten (Wochentage + Uhrzeit) für das
--     Kalender-Abo; der Feed nutzt denselben geheimen Link wie die Termine.
--   * streak_jokers: bis zu 2 Joker pro Monat, damit eine Gewohnheits-Serie an
--     einem verpassten Tag nicht reißt (nur für Gewohnheiten mit Serie).
-- Der Kunde pflegt alles selbst, der Coach darf mitlesen (wie Tagesdaten).
-- =====================================================================

create table public.training_deloads (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  status text not null check (status in ('active', 'dismissed', 'ended')),
  start_date date not null,
  end_date date not null check (end_date >= start_date and end_date <= start_date + 13),
  reasons text[] not null default '{}' check (cardinality(reasons) <= 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index training_deloads_client_idx on public.training_deloads (client_id, start_date desc);
create trigger training_deloads_touch before update on public.training_deloads for each row execute function private.touch_updated_at();
create trigger training_deloads_client_org before insert on public.training_deloads for each row execute function private.check_client_org();
create trigger training_deloads_protect before update on public.training_deloads for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'start_date', 'reasons', 'created_at');
alter table public.training_deloads enable row level security;
create policy training_deloads_select on public.training_deloads for select to authenticated using (private.can_view_daily(client_id));
create policy training_deloads_write on public.training_deloads for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.training_schedules (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  weekdays smallint[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  start_time time not null,
  minutes smallint not null check (minutes between 10 and 240),
  in_feed boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger training_schedules_touch before update on public.training_schedules for each row execute function private.touch_updated_at();
create trigger training_schedules_client_org before insert on public.training_schedules for each row execute function private.check_client_org();
create trigger training_schedules_protect before update on public.training_schedules for each row
  execute function private.protect_columns('organization_id', 'client_id');
alter table public.training_schedules enable row level security;
create policy training_schedules_select on public.training_schedules for select to authenticated using (private.can_view_daily(client_id));
create policy training_schedules_write on public.training_schedules for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create table public.streak_jokers (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  joker_date date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, joker_date)
);
create index streak_jokers_client_idx on public.streak_jokers (client_id, joker_date);
create trigger streak_jokers_client_org before insert on public.streak_jokers for each row execute function private.check_client_org();

-- Joker nur für eigene Gewohnheiten mit Serie, nur für die letzten 3 Tage, höchstens 2 je Kalendermonat
create or replace function private.streak_joker_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_tz text;
begin
  if not exists (select 1 from public.habits h where h.id = new.habit_id and h.client_id = new.client_id and h.streaks_enabled) then
    raise exception 'joker_habit' using errcode = '23514';
  end if;
  select coalesce(p.timezone, 'Europe/Berlin') into v_tz from public.clients c left join public.profiles p on p.id = c.user_id where c.id = new.client_id;
  if new.joker_date > (now() at time zone coalesce(v_tz, 'Europe/Berlin'))::date or new.joker_date < (now() at time zone coalesce(v_tz, 'Europe/Berlin'))::date - 3 then
    raise exception 'joker_date' using errcode = '23514';
  end if;
  if (select count(*) from public.streak_jokers j where j.client_id = new.client_id
      and date_trunc('month', j.joker_date) = date_trunc('month', new.joker_date)) >= 2 then
    raise exception 'joker_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger streak_jokers_rules before insert on public.streak_jokers for each row execute function private.streak_joker_rules();

alter table public.streak_jokers enable row level security;
create policy streak_jokers_select on public.streak_jokers for select to authenticated using (private.can_view_daily(client_id));
create policy streak_jokers_insert on public.streak_jokers for insert to authenticated with check (private.is_own_client(client_id));
create policy streak_jokers_delete on public.streak_jokers for delete to authenticated using (private.is_own_client(client_id));

-- Kalender-Abo: feste Trainingszeiten der eigenen Kunden-Zugänge (Selbst-Tracker und Kunden eines Coaches).
-- Nur Zeiten, Dauer, Zeitzone und Programmname – keine Übungen oder Werte.
create or replace function public.calendar_feed_training(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select f.user_id into v_user from public.calendar_feeds f where f.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_user is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('clientId', c.id, 'weekdays', s.weekdays, 'time', to_char(s.start_time, 'HH24:MI'), 'minutes', s.minutes,
      'timezone', coalesce(p.timezone, 'Europe/Berlin'), 'updatedAt', s.updated_at,
      'program', (select w.name from public.program_assignments a join public.workout_programs w on w.id = a.program_id
        where a.client_id = c.id and a.status in ('active', 'scheduled') and a.start_date <= current_date
          and (a.end_date is null or a.end_date >= current_date) order by a.start_date desc limit 1)))
    from public.clients c
    join public.training_schedules s on s.client_id = c.id and s.in_feed
    left join public.profiles p on p.id = c.user_id
    where c.user_id = v_user), '[]'::jsonb);
end $$;
revoke execute on function public.calendar_feed_training(text) from public;
grant execute on function public.calendar_feed_training(text) to anon, authenticated;
