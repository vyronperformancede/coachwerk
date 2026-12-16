-- =====================================================================
-- Einkaufsliste: Kunden und Selbst-Tracker haken Einträge ab und ergänzen eigene Artikel.
-- Grundsätze:
--   * Die Mengen selbst werden nicht gespeichert, sondern jedes Mal aus dem Ernährungsplan (bzw. dem Tagebuch)
--     berechnet. Gespeichert wird nur der Zustand: Zeitraum, Personen, abgehakte Schlüssel, eigene Artikel.
--   * Eine Liste je Kunde. Schreiben nur der Kunde selbst; sichtbar für Kunde und Coach (wie Tagesdaten).
-- =====================================================================

create or replace function private.valid_shopping_extras(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare e jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 50 then return false; end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if coalesce(e ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
    if jsonb_typeof(e -> 'name') is distinct from 'string' or char_length(btrim(e ->> 'name')) not between 1 and 80 then return false; end if;
    if exists (select 1 from jsonb_object_keys(e) k where k not in ('id', 'name')) then return false; end if;
  end loop;
  return true;
end $$;

create or replace function private.valid_shopping_keys(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select p is not null and cardinality(p) <= 400 and not exists (select 1 from unnest(p) k where k is null or k !~ '^[a-z0-9:-]{1,80}$')
$$;

create table public.client_shopping_lists (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period_start date not null,
  period_days smallint not null default 7 check (period_days between 1 and 14),
  people smallint not null default 1 check (people between 1 and 6),
  checked text[] not null default '{}' check (private.valid_shopping_keys(checked)),
  extras jsonb not null default '[]'::jsonb check (private.valid_shopping_extras(extras)),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.client_shopping_lists is 'Zustand der Einkaufsliste je Kunde (abgehakt, eigene Artikel, Zeitraum); Mengen kommen aus dem Plan';
create index client_shopping_lists_org on public.client_shopping_lists (organization_id);
create trigger client_shopping_lists_touch before update on public.client_shopping_lists for each row execute function private.touch_updated_at();
create trigger client_shopping_lists_client_org before insert on public.client_shopping_lists for each row execute function private.check_client_org();
create trigger client_shopping_lists_protect before update on public.client_shopping_lists for each row
  execute function private.protect_columns('client_id', 'organization_id', 'created_by', 'created_at');

alter table public.client_shopping_lists enable row level security;
create policy client_shopping_lists_select on public.client_shopping_lists for select to authenticated using (private.can_view_daily(client_id));
create policy client_shopping_lists_insert on public.client_shopping_lists for insert to authenticated with check (
  created_by = (select auth.uid()) and private.is_own_client(client_id)
);
create policy client_shopping_lists_update on public.client_shopping_lists for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy client_shopping_lists_delete on public.client_shopping_lists for delete to authenticated using (private.is_own_client(client_id));

grant select, insert, update, delete on public.client_shopping_lists to authenticated;
grant execute on function private.valid_shopping_extras(jsonb), private.valid_shopping_keys(text[]) to authenticated, service_role;
