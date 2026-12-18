-- =====================================================================
-- Runde 3 (ohne laufende Kosten), Paket Ernährung: Koffein-Uhr.
--   * caffeine_logs: getrunkene Koffein-Dosen (Uhrzeit + mg). Spiegel, Wert zur
--     Schlafenszeit und „letzte Tasse“ rechnet die App, es wird nichts davon gespeichert.
-- Produkt-Duell und Protein-Verteilung brauchen keine Tabellen (Tagebuch + Lebensmittel).
-- Der Kunde pflegt seine Einträge selbst, der Coach darf mitlesen (wie Tagesdaten).
-- =====================================================================

create table public.caffeine_logs (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  taken_at timestamptz not null,
  mg int not null check (mg between 1 and 1000),
  kind text not null default 'custom' check (kind in ('espresso', 'coffee', 'coldBrew', 'blackTea', 'greenTea', 'cola', 'energy', 'preworkout', 'custom')),
  created_at timestamptz not null default now()
);
create index caffeine_logs_client_idx on public.caffeine_logs (client_id, taken_at);
create trigger caffeine_logs_client_org before insert on public.caffeine_logs for each row execute function private.check_client_org();
create trigger caffeine_logs_protect before update on public.caffeine_logs for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

create or replace function private.caffeine_logs_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.caffeine_logs where client_id = new.client_id and taken_at > now() - interval '1 day') >= 30 then
    raise exception 'caffeine_limit' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger caffeine_logs_limit before insert on public.caffeine_logs for each row execute function private.caffeine_logs_limit();

alter table public.caffeine_logs enable row level security;
create policy caffeine_logs_select on public.caffeine_logs for select to authenticated using (private.can_view_daily(client_id));
create policy caffeine_logs_write on public.caffeine_logs for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
