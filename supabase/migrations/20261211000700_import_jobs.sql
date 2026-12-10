-- =====================================================================
-- Erweiterung §7: Import-Assistent (CSV, Excel, JSON) mit Zuordnung, Vorschau, Dublettenprüfung,
-- Fehlerbericht und Rückgängigmachen. Rohdaten werden nach 30 Tagen automatisch entfernt (Datensparsamkeit).
-- =====================================================================
create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  entity text not null check (entity in ('clients', 'exercises', 'measurements')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  format text not null check (format in ('csv', 'xlsx', 'json')),
  headers text[] not null check (cardinality(headers) between 1 and 200),
  rows jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array'),
  row_count int not null check (row_count between 0 and 2000),
  mapping jsonb not null default '{}'::jsonb,
  skip_duplicates boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'imported', 'undone')),
  stats jsonb not null default '{}'::jsonb,
  error_report jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  imported_at timestamptz,
  undone_at timestamptz,
  purged_at timestamptz
);
create index import_jobs_org_idx on public.import_jobs (organization_id, created_at desc);
create trigger import_jobs_protect before update on public.import_jobs
  for each row execute function private.protect_columns('organization_id', 'created_by', 'entity', 'file_name', 'format', 'headers', 'row_count', 'created_at');

create table public.import_job_items (
  job_id uuid not null references public.import_jobs (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  record_table text not null check (record_table in ('clients', 'exercises', 'body_measurements')),
  record_id uuid not null,
  primary key (job_id, record_id)
);

create or replace function private.can_manage_import(p_org uuid, p_entity text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_entity = 'exercises' then private.has_permission(p_org, 'exercises.manage')
              else private.has_permission(p_org, 'clients.manage') end;
$$;

alter table public.import_jobs enable row level security;
alter table public.import_job_items enable row level security;
create policy import_jobs_all on public.import_jobs for all to authenticated
  using (private.can_manage_import(organization_id, entity))
  with check (private.can_manage_import(organization_id, entity) and created_by = (select auth.uid()));
create policy import_job_items_all on public.import_job_items for all to authenticated
  using (exists (select 1 from public.import_jobs j where j.id = job_id and private.can_manage_import(j.organization_id, j.entity)))
  with check (exists (select 1 from public.import_jobs j where j.id = job_id and j.organization_id = import_job_items.organization_id
                      and private.can_manage_import(j.organization_id, j.entity)));

-- Importierte Messwerte (Quelle „import“): anlegen und wieder entfernen nur durch berechtigtes Team
create policy body_measurements_insert_import on public.body_measurements for insert to authenticated with check (
  created_by = (select auth.uid()) and source = 'import' and checkin_id is null
  and private.can_write_progress(client_id) and private.has_permission(organization_id, 'clients.manage')
);
create policy body_measurements_delete_import on public.body_measurements for delete to authenticated using (
  source = 'import' and private.can_write_progress(client_id) and private.has_permission(organization_id, 'clients.manage')
);

-- Rohdaten der Importdatei nach 30 Tagen entfernen (Fehlerbericht und Statistik bleiben)
create or replace function public.purge_import_jobs()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.import_jobs set rows = '[]'::jsonb, purged_at = now()
  where purged_at is null and created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_import_jobs() from public, anon, authenticated;
grant execute on function public.purge_import_jobs() to service_role;

grant execute on all functions in schema private to authenticated;
