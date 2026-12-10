-- Phase 23: Dokumentenbibliothek
-- PDFs/Dateien, Artikel, externe Links, Videos; Kategorien, Tags, Suche; Zielgruppen (alle Kunden,
-- ausgewählte Kunden/Gruppen, nur Team); zeitgesteuerte Freigabe; Lesebestätigung; Versionierung.

create type public.library_kind as enum ('file', 'article', 'link', 'video');
create type public.library_status as enum ('draft', 'published', 'archived');
create type public.library_audience as enum ('all_clients', 'selected', 'team');

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.library_kind not null,
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 1000),
  category text check (char_length(category) between 1 and 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  body text check (char_length(body) <= 50000),
  url text check (url ~ '^https://[^\s]+$' and char_length(url) <= 500),
  file_id uuid,
  file_name text check (char_length(file_name) <= 200),
  version int not null default 1 check (version >= 1),
  status public.library_status not null default 'draft',
  audience public.library_audience not null default 'all_clients',
  available_from timestamptz,
  require_ack boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  -- Veröffentlichte Inhalte müssen vollständig sein
  constraint library_items_publishable check (
    status <> 'published' or (
      (kind = 'article' and body is not null and char_length(btrim(body)) > 0)
      or (kind = 'link' and url is not null)
      or (kind = 'video' and (url is not null or file_id is not null))
      or (kind = 'file' and file_id is not null)
    )
  )
);
create index library_items_org_idx on public.library_items (organization_id, status, updated_at desc);
create index library_items_tags_idx on public.library_items using gin (tags);

-- Dateien der Bibliothek: dritter Geltungsbereich in public.files
alter table public.files add column library_item_id uuid references public.library_items (id) on delete cascade;
create index files_library_idx on public.files (library_item_id) where library_item_id is not null;
alter table public.files drop constraint files_scope_path;
alter table public.files add constraint files_scope_path check (
  (client_id is not null and conversation_id is null and library_item_id is null
    and path like organization_id::text || '/' || client_id::text || '/' || purpose::text || '/' || id::text || '.%')
  or (client_id is null and conversation_id is not null and library_item_id is null and purpose = 'message'
    and path like organization_id::text || '/conversations/' || conversation_id::text || '/' || id::text || '.%')
  or (client_id is null and conversation_id is null and library_item_id is not null and purpose = 'document'
    and path like organization_id::text || '/library/' || library_item_id::text || '/' || id::text || '.%')
);
alter table public.library_items add constraint library_items_file_fk
  foreign key (file_id) references public.files (id) on delete set null;

create table public.library_item_targets (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.library_items (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  group_id uuid references public.client_groups (id) on delete cascade,
  check ((client_id is null) <> (group_id is null))
);
create unique index library_targets_client_uq on public.library_item_targets (item_id, client_id) where client_id is not null;
create unique index library_targets_group_uq on public.library_item_targets (item_id, group_id) where group_id is not null;
create index library_targets_client_idx on public.library_item_targets (client_id) where client_id is not null;
create index library_targets_group_idx on public.library_item_targets (group_id) where group_id is not null;

create table public.library_item_versions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.library_items (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  version int not null,
  title text not null,
  description text,
  body text,
  url text,
  file_id uuid references public.files (id) on delete set null,
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (item_id, version)
);

create table public.library_reads (
  item_id uuid not null references public.library_items (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  version int not null,
  first_read_at timestamptz not null default now(),
  read_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_version int,
  primary key (item_id, client_id)
);
create index library_reads_client_idx on public.library_reads (client_id);

-- ---------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------
create or replace function private.library_item_before()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.file_id is not null and (tg_op = 'INSERT' or new.file_id is distinct from old.file_id) then
    if not exists (select 1 from public.files f where f.id = new.file_id and f.library_item_id = new.id and f.status = 'ready') then
      raise exception 'library_file_mismatch' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'INSERT' then
    new.version := 1;
    new.published_at := case when new.status = 'published' then now() end;
  elsif new.status = 'published' and old.status <> 'published' and old.published_at is null then
    new.published_at := now();
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    -- Inhaltliche Änderung an einem bereits veröffentlichten Eintrag → neue Version
    if old.published_at is not null and (
      new.title is distinct from old.title or new.body is distinct from old.body
      or new.url is distinct from old.url or new.file_id is distinct from old.file_id
      or new.description is distinct from old.description
    ) then
      insert into public.library_item_versions (item_id, organization_id, version, title, description, body, url, file_id, changed_by)
      values (old.id, old.organization_id, old.version, old.title, old.description, old.body, old.url, old.file_id, auth.uid());
      new.version := old.version + 1;
    end if;
  end if;
  return new;
end $$;
create trigger library_items_protect before update on public.library_items for each row
  execute function private.protect_columns('id', 'organization_id', 'kind', 'version', 'created_by', 'created_at', 'published_at');
create trigger library_items_zbefore before insert or update on public.library_items for each row
  execute function private.library_item_before();

create or replace function private.library_target_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.library_items i where i.id = new.item_id and i.organization_id = new.organization_id)
    or (new.client_id is not null and not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id))
    or (new.group_id is not null and not exists (select 1 from public.client_groups g where g.id = new.group_id and g.organization_id = new.organization_id)) then
    raise exception 'library_target_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger library_targets_org before insert or update on public.library_item_targets for each row
  execute function private.library_target_org();

-- ---------------------------------------------------------------------
-- Sichtbarkeit
-- ---------------------------------------------------------------------
-- Kunde (eingeloggt) sieht einen Eintrag, wenn er veröffentlicht, freigegeben und an ihn gerichtet ist.
create or replace function private.client_library_access(p_item uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
  from public.library_items i
  join public.clients c on c.organization_id = i.organization_id and c.user_id = (select auth.uid())
    and c.status not in ('archived', 'cancelled', 'prospect')
  join public.organizations o on o.id = i.organization_id and o.status = 'active'
  where i.id = p_item and i.status = 'published'
    and (i.available_from is null or i.available_from <= now())
    and (
      i.audience = 'all_clients'
      or (i.audience = 'selected' and exists (
        select 1 from public.library_item_targets t
        where t.item_id = i.id and (
          t.client_id = c.id
          or exists (select 1 from public.client_group_members gm where gm.group_id = t.group_id and gm.client_id = c.id)
        )
      ))
    )
  limit 1;
$$;

create or replace function private.can_read_library_item(p_item uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.library_items i where i.id = p_item and private.is_org_staff(i.organization_id))
    or private.client_library_access(p_item) is not null;
$$;

-- Dateien: Team sieht alle Versionen, Kunden nur die aktuelle Datei eines sichtbaren Eintrags
create or replace function private.can_read_library_file(p_item uuid, p_file uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.library_items i where i.id = p_item and private.is_org_staff(i.organization_id))
    or (private.client_library_access(p_item) is not null
        and exists (select 1 from public.library_items i where i.id = p_item and i.file_id = p_file));
$$;

create or replace function private.check_file_scope()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null then
    if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
      raise exception 'client_org_mismatch' using errcode = '23514';
    end if;
  elsif new.conversation_id is not null then
    if not exists (select 1 from public.conversations c where c.id = new.conversation_id and c.organization_id = new.organization_id) then
      raise exception 'conversation_org_mismatch' using errcode = '23514';
    end if;
  elsif not exists (select 1 from public.library_items i where i.id = new.library_item_id and i.organization_id = new.organization_id) then
    raise exception 'library_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger files_protect on public.files;
create trigger files_protect before update on public.files for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'conversation_id', 'library_item_id', 'uploaded_by', 'purpose', 'bucket', 'path', 'mime_type', 'size_bytes', 'created_at');

create or replace function private.can_read_file(p_file uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files f
    where f.id = p_file and (
      case when f.library_item_id is not null then private.can_read_library_file(f.library_item_id, f.id)
      else private.can_see_file_scope(f.client_id, f.conversation_id) end
    )
  );
$$;

drop policy files_select on public.files;
create policy files_select on public.files for select to authenticated using (
  case when library_item_id is not null then private.can_read_library_file(library_item_id, id)
  else private.can_see_file_scope(client_id, conversation_id) end
);
drop policy files_insert on public.files;
create policy files_insert on public.files for insert to authenticated with check (
  uploaded_by = (select auth.uid())
  and status = 'pending'
  and case
    when client_id is not null then private.is_own_client(client_id) or private.can_staff_access_client(client_id)
    when conversation_id is not null then private.can_post_message(conversation_id)
    else private.has_permission(organization_id, 'library.manage')
  end
);

drop policy client_files_read on storage.objects;
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and case when f.library_item_id is not null then private.can_read_library_file(f.library_item_id, f.id)
      else private.can_see_file_scope(f.client_id, f.conversation_id) end
  )
);
-- Bibliotheksdateien dürfen alle mit library.manage entfernen (nicht nur der Hochladende)
create policy library_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name and f.library_item_id is not null
      and private.has_permission(f.organization_id, 'library.manage')
  )
);
create policy files_delete_library on public.files for delete to authenticated using (
  library_item_id is not null and private.has_permission(organization_id, 'library.manage')
);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.library_items enable row level security;
alter table public.library_item_targets enable row level security;
alter table public.library_item_versions enable row level security;
alter table public.library_reads enable row level security;

create policy library_items_select on public.library_items for select to authenticated using (
  private.is_org_staff(organization_id) or private.client_library_access(id) is not null
);
create policy library_items_insert on public.library_items for insert to authenticated with check (
  private.has_permission(organization_id, 'library.manage') and created_by = (select auth.uid())
);
create policy library_items_update on public.library_items for update to authenticated
  using (private.has_permission(organization_id, 'library.manage'))
  with check (private.has_permission(organization_id, 'library.manage'));
create policy library_items_delete on public.library_items for delete to authenticated
  using (private.has_permission(organization_id, 'library.manage'));

create policy library_targets_select on public.library_item_targets for select to authenticated using (private.is_org_staff(organization_id));
create policy library_targets_write on public.library_item_targets for all to authenticated
  using (private.has_permission(organization_id, 'library.manage'))
  with check (private.has_permission(organization_id, 'library.manage'));

create policy library_versions_select on public.library_item_versions for select to authenticated using (private.is_org_staff(organization_id));

create policy library_reads_select on public.library_reads for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);

-- Lesen/Bestätigen durch den Kunden
create or replace function public.mark_library_read(p_item uuid, p_ack boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid;
  v_item public.library_items;
begin
  v_client := private.client_library_access(p_item);
  if v_client is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_item from public.library_items where id = p_item;
  if p_ack and not v_item.require_ack then raise exception 'ack_not_required' using errcode = '22023'; end if;
  insert into public.library_reads (item_id, client_id, organization_id, version, acknowledged_at, acknowledged_version)
  values (p_item, v_client, v_item.organization_id, v_item.version,
          case when p_ack then now() end, case when p_ack then v_item.version end)
  on conflict (item_id, client_id) do update set
    version = excluded.version,
    read_at = now(),
    acknowledged_at = case when p_ack then now() else public.library_reads.acknowledged_at end,
    acknowledged_version = case when p_ack then excluded.version else public.library_reads.acknowledged_version end;
end $$;
revoke all on function public.mark_library_read(uuid, boolean) from public, anon;
grant execute on function public.mark_library_read(uuid, boolean) to authenticated;

grant execute on all functions in schema private to authenticated;
