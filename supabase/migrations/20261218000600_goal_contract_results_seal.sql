-- =====================================================================
-- Zielvertrag (N13) und Ergebnis-Siegel (N17).
--   * Zielvertrag: Coach legt Ziel + Meilensteine (Messwert, Zielwert, Termin) an und
--     unterschreibt mit dem Anlegen; der Kunde bestätigt per eingetipptem Namen (RPC).
--     Meilensteine hakt die App aus den Messwerten ab. Nach der Kundenbestätigung
--     sind Ziel und Meilensteine fest (nur Status änderbar).
--   * Ergebnis-Siegel: anonyme Durchschnittswerte auf der Coach-Website, nur wenn der
--     Coach es einschaltet und genug Kunden (≥ 5) bzw. Check-ins (≥ 20) vorliegen.
-- =====================================================================

create table public.goal_contracts (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  goal text not null check (char_length(btrim(goal)) between 1 and 1000),
  -- [{"label":"…","metric_key":"weight","start":82.0,"target":78.0,"due":"2027-03-01"}], 1–6 Einträge
  milestones jsonb not null default '[]'::jsonb check (jsonb_typeof(milestones) = 'array' and jsonb_array_length(milestones) between 1 and 6 and pg_column_size(milestones) < 4000),
  start_date date not null,
  end_date date,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  coach_signed_by uuid not null references auth.users (id),
  coach_signed_at timestamptz not null default now(),
  coach_signed_name text check (char_length(coach_signed_name) <= 120),
  client_signature text check (client_signature is null or char_length(btrim(client_signature)) between 2 and 120),
  client_signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date > start_date),
  check ((client_signature is null) = (client_signed_at is null))
);
create unique index goal_contracts_one_active on public.goal_contracts (client_id) where status = 'active';
create trigger goal_contracts_touch before update on public.goal_contracts for each row execute function private.touch_updated_at();
create trigger goal_contracts_client_org before insert on public.goal_contracts for each row execute function private.check_client_org();
create trigger goal_contracts_protect before update on public.goal_contracts for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'coach_signed_by', 'coach_signed_name', 'coach_signed_at', 'created_at');

-- Nach der Bestätigung des Kunden: Inhalt fest; Unterschrift nur über die RPC
create or replace function private.goal_contracts_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.client_signature is distinct from old.client_signature or new.client_signed_at is distinct from old.client_signed_at)
     and coalesce(current_setting('app.goal_contract_sign', true), '') <> 'on' then
    raise exception 'goal_contract_signature' using errcode = '42501';
  end if;
  if old.client_signed_at is not null and (new.title, new.goal, new.milestones, new.start_date, new.end_date)
     is distinct from (old.title, old.goal, old.milestones, old.start_date, old.end_date) then
    raise exception 'goal_contract_locked' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger goal_contracts_guard before update on public.goal_contracts for each row execute function private.goal_contracts_guard();

alter table public.goal_contracts enable row level security;
create policy goal_contracts_select on public.goal_contracts for select to authenticated using (private.can_view_daily(client_id));
create policy goal_contracts_insert on public.goal_contracts for insert to authenticated
  with check (private.can_coach_client(client_id) and coach_signed_by = auth.uid());
create policy goal_contracts_update on public.goal_contracts for update to authenticated
  using (private.can_coach_client(client_id)) with check (private.can_coach_client(client_id));
create policy goal_contracts_delete on public.goal_contracts for delete to authenticated
  using (private.can_coach_client(client_id) and client_signed_at is null);

-- Kunde bestätigt den eigenen aktiven Vertrag mit seinem Namen
create or replace function public.sign_goal_contract(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.goal_contracts;
begin
  select * into c from public.goal_contracts where id = p_id;
  if c.id is null or not private.is_own_client(c.client_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if c.status <> 'active' or c.client_signed_at is not null then raise exception 'goal_contract_closed' using errcode = '23514'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  perform set_config('app.goal_contract_sign', 'on', true);
  update public.goal_contracts set client_signature = btrim(p_name), client_signed_at = now() where id = p_id;
  perform set_config('app.goal_contract_sign', 'off', true);
end $$;
revoke all on function public.sign_goal_contract(uuid, text) from public;
grant execute on function public.sign_goal_contract(uuid, text) to authenticated;

-- ---------- Ergebnis-Siegel ----------
alter table public.coach_sites add column show_results_seal boolean not null default false;

-- Kennzahlen einer Organisation (nur Aggregat; null, wenn zu wenige Daten)
create or replace function private.results_seal(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with base as (
    select c.id, coalesce(c.coaching_start, (c.created_at at time zone 'Europe/Berlin')::date) as s
    from public.clients c
    -- Beispielkunden zählen nicht, außer im Vorführkonto (Organisation selbst is_demo)
    where c.organization_id = p_org
      and (not c.is_demo or exists (select 1 from public.organizations o where o.id = p_org and o.is_demo))
  ), win as (
    select b.id,
      (array_agg(m.value order by m.measured_on desc))[1] - (array_agg(m.value order by m.measured_on))[1] as delta
    from base b
    join public.body_measurements m on m.client_id = b.id and m.metric_key = 'weight' and m.measured_on between b.s and b.s + 84
    where b.s <= current_date - 84
    group by b.id
    having count(*) >= 2 and max(m.measured_on) - min(m.measured_on) >= 42
  ), ci as (
    select count(*) as total, count(*) filter (where k.status <> 'open') as done
    from public.checkins k
    where k.organization_id = p_org and k.due_date between current_date - 90 and current_date
      and exists (select 1 from base b where b.id = k.client_id)
  )
  select jsonb_build_object(
    'clients', (select count(*) from win),
    'avg_kg_12w', case when (select count(*) from win) >= 5 then (select round(avg(delta)::numeric, 1) from win) end,
    'checkin_rate', case when (select total from ci) >= 20 then (select round(done::numeric / total, 2) from ci) end
  );
$$;

create or replace function public.public_results_seal(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.results_seal(o.id)
  from public.organizations o
  join public.coach_sites s on s.organization_id = o.id and s.published and s.show_results_seal
  where o.slug = p_slug and o.status = 'active';
$$;
revoke all on function public.public_results_seal(text) from public;
grant execute on function public.public_results_seal(text) to anon, authenticated;

-- Vorschau für das eigene Team (auch ausgeschaltet/unveröffentlicht)
create or replace function public.results_seal_preview(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.results_seal(p_org);
end $$;
revoke all on function public.results_seal_preview(uuid) from public;
grant execute on function public.results_seal_preview(uuid) to authenticated;
