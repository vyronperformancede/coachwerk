-- =====================================================================
-- Wenn-Dann-Pläne (N8) und Gewohnheits-Ketten (N9).
--   Je Gewohnheit ein Plan des Kunden: Auslöser („Wenn ich …“) und/oder die
--   Gewohnheit, nach der sie in einer Kette folgt. Auch für Gewohnheiten vom
--   Coach: Der Kunde pflegt den Plan selbst, der Coach sieht ihn.
-- =====================================================================

create table public.habit_plans (
  habit_id uuid primary key references public.habits (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  cue text check (cue is null or char_length(btrim(cue)) between 1 and 160),
  after_habit_id uuid references public.habits (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (after_habit_id is null or after_habit_id <> habit_id),
  check (cue is not null or after_habit_id is not null)
);
create index habit_plans_client on public.habit_plans (client_id);
create trigger habit_plans_touch before update on public.habit_plans for each row execute function private.touch_updated_at();
create trigger habit_plans_client_org before insert on public.habit_plans for each row execute function private.check_client_org();
create trigger habit_plans_protect before update on public.habit_plans for each row
  execute function private.protect_columns('habit_id', 'organization_id', 'client_id', 'created_at');

-- Beide Gewohnheiten gehören demselben Kunden; keine Kreise in der Kette
create or replace function private.habit_plans_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cur uuid := new.after_habit_id;
  steps int := 0;
begin
  if not exists (select 1 from public.habits h where h.id = new.habit_id and h.client_id = new.client_id) then
    raise exception 'habit_plan_owner' using errcode = '23514';
  end if;
  if cur is not null and not exists (select 1 from public.habits h where h.id = cur and h.client_id = new.client_id) then
    raise exception 'habit_plan_owner' using errcode = '23514';
  end if;
  while cur is not null and steps < 50 loop
    if cur = new.habit_id then raise exception 'habit_plan_cycle' using errcode = '23514'; end if;
    select p.after_habit_id into cur from public.habit_plans p where p.habit_id = cur;
    steps := steps + 1;
  end loop;
  return new;
end $$;
create trigger habit_plans_check before insert or update on public.habit_plans for each row execute function private.habit_plans_check();

alter table public.habit_plans enable row level security;
create policy habit_plans_select on public.habit_plans for select to authenticated using (private.can_view_daily(client_id));
create policy habit_plans_write on public.habit_plans for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
