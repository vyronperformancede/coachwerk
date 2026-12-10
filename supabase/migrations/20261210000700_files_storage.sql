-- Private Dateiablage (Supabase Storage) für kundenbezogene Dateien:
-- Check-in-Fotos/-Anhänge, Coach-Audio/-Video-Feedback, später Fortschrittsbilder und Chat-Anhänge.
--
-- Ablauf beim Upload (serverseitig, src/server/files.ts):
--   1. Typ/Größe prüfen (Magic Bytes), Bilder neu kodieren (EXIF entfernt)
--   2. Zeile in public.files anlegen (ID vorab erzeugt, Status 'pending')
--   3. Objekt hochladen – Storage-Policy verlangt die passende files-Zeile des Hochladenden
--   4. Status 'ready' setzen
-- Abruf nur über kurzlebige Signed URLs nach RLS-Prüfung der files-Zeile.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-files', 'client-files', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
        'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4',
        'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create type public.file_purpose as enum ('checkin', 'checkin_feedback', 'progress_photo', 'message', 'document');

create table public.files (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  uploaded_by uuid references auth.users (id) on delete set null,
  purpose public.file_purpose not null,
  bucket text not null default 'client-files' check (bucket = 'client-files'),
  path text not null unique check (char_length(path) <= 300),
  mime_type text not null check (char_length(mime_type) <= 100),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 52428800),
  width int,
  height int,
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  -- Pfad muss zu Organisation/Kunde passen: <org>/<client>/<purpose>/<id>.<ext>
  check (path like organization_id::text || '/' || client_id::text || '/' || purpose::text || '/' || id::text || '.%')
);
create index files_client_idx on public.files (client_id, purpose, created_at desc);
create index files_uploader_pending_idx on public.files (uploaded_by) where status = 'pending';

create trigger files_client_org before insert on public.files for each row execute function private.check_client_org();
-- Nach dem Anlegen dürfen nur Status/Abmessungen geändert werden
create trigger files_protect before update on public.files for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'uploaded_by', 'purpose', 'bucket', 'path', 'mime_type', 'size_bytes', 'created_at');

alter table public.files enable row level security;

create or replace function private.can_read_file(p_file uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files f
    where f.id = p_file and (private.is_own_client(f.client_id) or private.can_staff_access_client(f.client_id))
  );
$$;

create policy files_select on public.files for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy files_insert on public.files for insert to authenticated with check (
  uploaded_by = (select auth.uid())
  and status = 'pending'
  and (private.is_own_client(client_id) or private.can_staff_access_client(client_id))
);
create policy files_update on public.files for update to authenticated
  using (uploaded_by = (select auth.uid()))
  with check (uploaded_by = (select auth.uid()));
create policy files_delete on public.files for delete to authenticated using (uploaded_by = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Storage-Policies: Zugriff ausschließlich über die files-Metadaten
-- ---------------------------------------------------------------------
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and (private.is_own_client(f.client_id) or private.can_staff_access_client(f.client_id))
  )
);
create policy client_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and f.uploaded_by = (select auth.uid()) and f.status = 'pending'
  )
);
create policy client_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name and f.uploaded_by = (select auth.uid())
  )
);

grant execute on all functions in schema private to authenticated;
