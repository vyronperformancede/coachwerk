-- Personal-Training-Live-Modus (Erweiterung §8): Trainer führt eine Einheit mit einem oder mehreren Athleten
-- und dokumentiert Sätze direkt. Jede Teilnahme ist eine normale workout_session des Kunden (individuelle Historie,
-- Rekorde und Statistiken bleiben unverändert nutzbar), markiert mit live_session_id und logged_by.

create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  coach_user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid references public.client_groups (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index live_sessions_org_idx on public.live_sessions (organization_id, started_at desc);
create trigger live_sessions_touch before update on public.live_sessions for each row execute function private.touch_updated_at();
create trigger live_sessions_protect before update on public.live_sessions for each row
  execute function private.protect_columns('id', 'organization_id', 'coach_user_id', 'created_at');

create or replace function private.live_sessions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.role() = 'authenticated' then new.coach_user_id := auth.uid(); end if;
  if new.group_id is not null and not exists (select 1 from public.client_groups g where g.id = new.group_id and g.organization_id = new.organization_id) then
    raise exception 'group_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger live_sessions_guard before insert on public.live_sessions for each row execute function private.live_sessions_guard();

alter table public.live_sessions enable row level security;
create policy live_sessions_select on public.live_sessions for select to authenticated using (private.has_permission(organization_id, 'training.manage'));
create policy live_sessions_insert on public.live_sessions for insert to authenticated with check (private.has_permission(organization_id, 'training.manage'));
create policy live_sessions_update on public.live_sessions for update to authenticated
  using (private.has_permission(organization_id, 'training.manage')) with check (private.has_permission(organization_id, 'training.manage'));
grant select, insert, update on public.live_sessions to authenticated;

alter table public.workout_sessions
  add column live_session_id uuid references public.live_sessions (id) on delete set null,
  add column logged_by uuid references auth.users (id) on delete set null;
create index workout_sessions_live_idx on public.workout_sessions (live_session_id) where live_session_id is not null;
create trigger workout_sessions_protect_live before update on public.workout_sessions for each row
  execute function private.protect_columns('live_session_id', 'logged_by');

create or replace function private.is_live_workout(p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_sessions s where s.id = p_session and s.live_session_id is not null);
$$;

create or replace function private.workout_sessions_live_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.live_session_id is not null then
    if not exists (select 1 from public.live_sessions l where l.id = new.live_session_id and l.organization_id = new.organization_id) then
      raise exception 'live_session_mismatch' using errcode = '23514';
    end if;
    if auth.role() = 'authenticated' then new.logged_by := auth.uid(); end if;
  else
    new.logged_by := null;
  end if;
  return new;
end $$;
create trigger workout_sessions_live_guard before insert on public.workout_sessions for each row execute function private.workout_sessions_live_guard();

-- Kunden pflegen nur eigene, selbst erfasste Einheiten; vom Trainer erfasste Live-Einheiten sind für sie schreibgeschützt.
drop policy sessions_insert_own on public.workout_sessions;
create policy sessions_insert_own on public.workout_sessions for insert to authenticated
  with check (private.is_own_client(client_id) and live_session_id is null);
create policy sessions_insert_live on public.workout_sessions for insert to authenticated
  with check (live_session_id is not null and private.can_staff_client_perm(client_id, 'training.manage'));
drop policy sessions_update on public.workout_sessions;
create policy sessions_update on public.workout_sessions for update to authenticated
  using ((private.is_own_client(client_id) and live_session_id is null) or private.can_staff_client_perm(client_id, 'training.manage'))
  with check ((private.is_own_client(client_id) and live_session_id is null) or private.can_staff_client_perm(client_id, 'training.manage'));
drop policy sessions_delete_own on public.workout_sessions;
create policy sessions_delete_own on public.workout_sessions for delete to authenticated
  using (private.is_own_client(client_id) and status <> 'completed' and live_session_id is null);

drop policy sets_insert_own on public.workout_sets;
create policy sets_insert_own on public.workout_sets for insert to authenticated
  with check (private.is_own_client(client_id) and not private.is_live_workout(session_id));
create policy sets_insert_live on public.workout_sets for insert to authenticated
  with check (private.is_live_workout(session_id) and private.can_staff_client_perm(client_id, 'training.manage'));
drop policy sets_update on public.workout_sets;
create policy sets_update on public.workout_sets for update to authenticated
  using ((private.is_own_client(client_id) and not private.is_live_workout(session_id)) or private.can_staff_client_perm(client_id, 'training.manage'))
  with check ((private.is_own_client(client_id) and not private.is_live_workout(session_id)) or private.can_staff_client_perm(client_id, 'training.manage'));
drop policy sets_delete_own on public.workout_sets;
create policy sets_delete_own on public.workout_sets for delete to authenticated
  using (private.is_own_client(client_id) and not private.is_live_workout(session_id));
create policy sets_delete_live on public.workout_sets for delete to authenticated
  using (private.is_live_workout(session_id) and private.can_staff_client_perm(client_id, 'training.manage'));
