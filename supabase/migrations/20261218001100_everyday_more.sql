-- =====================================================================
-- Runde 2, Paket 3b (ohne laufende Kosten):
--   * posture_checks: Haltungs-Check per Kamera (nur Messwerte, kein Bild). Coach liest mit wie Tagesdaten.
--   * pregnancy_profiles: Schwangerschafts-Modus (Gesundheitsdaten). Nur die Person selbst, und nur wenn der
--     globale Schalter module.pregnancy an ist (Standard: aus, erst nach Datenschutzprüfung einschalten).
-- =====================================================================

create table public.posture_checks (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  view text not null check (view in ('front', 'side')),
  shoulder_tilt numeric(5, 1) check (shoulder_tilt between -45 and 45),
  hip_tilt numeric(5, 1) check (hip_tilt between -45 and 45),
  head_shift numeric(5, 1) check (head_shift between -100 and 100),
  head_forward numeric(5, 1) check (head_forward between -100 and 100),
  shoulder_forward numeric(5, 1) check (shoulder_forward between -100 and 100),
  score smallint not null check (score between 0 and 100),
  created_at timestamptz not null default now()
);
create index posture_checks_client_idx on public.posture_checks (client_id, created_at desc);
create trigger posture_checks_client_org before insert on public.posture_checks for each row execute function private.check_client_org();

create or replace function private.posture_checks_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.posture_checks where client_id = new.client_id) >= 200 then
    raise exception 'posture_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger posture_checks_limit before insert on public.posture_checks for each row execute function private.posture_checks_limit();

alter table public.posture_checks enable row level security;
create policy posture_checks_select on public.posture_checks for select to authenticated using (private.can_view_daily(client_id));
create policy posture_checks_insert on public.posture_checks for insert to authenticated with check (private.is_own_client(client_id));
create policy posture_checks_delete on public.posture_checks for delete to authenticated using (private.is_own_client(client_id));

insert into public.feature_flags (key, description, enabled) values
  ('module.pregnancy', 'Schwangerschafts-Modus (Gesundheitsdaten; erst nach Datenschutzprüfung und Ergänzung der Datenschutzerklärung aktivieren)', false)
on conflict (key) do nothing;

create or replace function private.pregnancy_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'module.pregnancy'), false);
$$;
grant execute on function private.pregnancy_on() to authenticated;

create table public.pregnancy_profiles (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  due_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger pregnancy_profiles_touch before update on public.pregnancy_profiles for each row execute function private.touch_updated_at();
create trigger pregnancy_profiles_client_org before insert on public.pregnancy_profiles for each row execute function private.check_client_org();
create trigger pregnancy_profiles_protect before update on public.pregnancy_profiles for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_at');
alter table public.pregnancy_profiles enable row level security;
create policy pregnancy_profiles_own on public.pregnancy_profiles for all to authenticated
  using (private.is_own_client(client_id) and private.pregnancy_on())
  with check (private.is_own_client(client_id) and private.pregnancy_on());
