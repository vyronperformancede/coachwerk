-- =====================================================================
-- Bilder und Videos in Community-Beiträgen
-- Grundsätze:
--   * Eigener privater Bucket 'community-media' (Pfad <org>/<bereich>/<id>.<ext>), Auslieferung nur über kurzlebige Signed URLs.
--   * Sichtbar ist ein Medium genau dann, wenn der zugehörige Beitrag sichtbar ist (RLS von community_posts greift mit);
--     vor dem Veröffentlichen sieht es nur die hochladende Person.
--   * Upload direkt in den Speicher (Vercel-Grenze 4,5 MB), Typprüfung per Magic Bytes serverseitig vor 'ready'.
--   * Bilder werden im Browser verkleinert und neu kodiert (entfernt Standort-/EXIF-Daten).
--   * Gelöschte Beiträge, abgebrochene und nie veröffentlichte Uploads räumt der Systemjob auf.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Beiträge dürfen nur aus Medien bestehen (Text oder Medien prüft die Server Action)
alter table public.community_posts drop constraint community_posts_body_check;
alter table public.community_posts add constraint community_posts_body_check check (char_length(body) <= 4000);

create table public.community_media (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  space_id uuid not null references public.community_spaces (id) on delete cascade,
  post_id uuid references public.community_posts (id) on delete set null,
  uploaded_by uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('image', 'video')),
  path text not null unique check (char_length(path) <= 300),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime')),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 52428800),
  width int check (width is null or width between 1 and 10000),
  height int check (height is null or height between 1 and 10000),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  position smallint not null default 0 check (position between 0 and 9),
  -- Beitrag gelöscht: Medium wird nicht mehr angezeigt und vom Systemjob entfernt
  detached_at timestamptz,
  created_at timestamptz not null default now(),
  check (path like organization_id::text || '/' || space_id::text || '/' || id::text || '.%'),
  check ((kind = 'image') = (mime_type like 'image/%'))
);
create index community_media_post_idx on public.community_media (post_id, position) where post_id is not null;
create index community_media_cleanup_idx on public.community_media (created_at) where post_id is null;

create or replace function private.community_media_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_post public.community_posts;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.community_spaces s where s.id = new.space_id and s.organization_id = new.organization_id) then
      raise exception 'space_org_mismatch' using errcode = '23514';
    end if;
    if not private.is_org_staff(new.organization_id)
       and exists (select 1 from public.community_spaces s where s.id = new.space_id and s.posting = 'staff') then
      raise exception 'staff_only' using errcode = '42501';
    end if;
    -- Missbrauchsschutz: höchstens 60 Uploads je Person und Stunde
    if (select count(*) from public.community_media m where m.uploaded_by = new.uploaded_by and m.created_at > now() - interval '1 hour') >= 60 then
      raise exception 'rate_limited' using errcode = '54000';
    end if;
    new.created_at := now(); new.detached_at := null;
    return new;
  end if;

  if new.id <> old.id or new.organization_id <> old.organization_id or new.space_id <> old.space_id
     or new.uploaded_by is distinct from old.uploaded_by or new.kind <> old.kind or new.path <> old.path
     or new.mime_type <> old.mime_type or new.size_bytes <> old.size_bytes or new.created_at <> old.created_at then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  if old.status = 'ready' and new.status = 'pending' then raise exception 'protected_columns' using errcode = '42501'; end if;

  if new.post_id is distinct from old.post_id then
    if new.post_id is null then
      -- Beitrag gelöscht (ON DELETE SET NULL) oder Medium entfernt: zum Aufräumen vormerken
      new.detached_at := now();
    else
      if old.post_id is not null or old.detached_at is not null or new.status <> 'ready' then
        raise exception 'media_not_attachable' using errcode = '42501';
      end if;
      select * into v_post from public.community_posts p where p.id = new.post_id;
      if v_post.id is null or v_post.space_id <> new.space_id or v_post.author_id is distinct from (select auth.uid())
         or new.uploaded_by is distinct from (select auth.uid()) then
        raise exception 'media_not_attachable' using errcode = '42501';
      end if;
      if (select count(*) from public.community_media m where m.post_id = new.post_id) >= 4 then
        raise exception 'too_many_media' using errcode = '23514';
      end if;
    end if;
  end if;
  if new.detached_at is distinct from old.detached_at and new.post_id is not null then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger community_media_guard before insert or update on public.community_media for each row execute function private.community_media_guard();

alter table public.community_media enable row level security;
-- Sichtbar, wenn der Beitrag für mich sichtbar ist (RLS von community_posts greift in der Unterabfrage) – oder eigener Upload
create policy community_media_select on public.community_media for select to authenticated using (
  detached_at is null and (
    (uploaded_by = (select auth.uid()) and post_id is null)
    or (post_id is not null and exists (select 1 from public.community_posts p where p.id = post_id))
  )
);
create policy community_media_insert on public.community_media for insert to authenticated with check (
  uploaded_by = (select auth.uid()) and status = 'pending' and post_id is null and private.can_read_space(space_id)
);
create policy community_media_update on public.community_media for update to authenticated
  using (uploaded_by = (select auth.uid()) and detached_at is null)
  with check (uploaded_by = (select auth.uid()));
create policy community_media_delete on public.community_media for delete to authenticated using (
  uploaded_by = (select auth.uid()) and post_id is null
);

-- Speicher: Lesen nur, was als Medium sichtbar ist; Hochladen nur in den eigenen, noch offenen Pfad
create policy community_media_read on storage.objects for select to authenticated using (
  bucket_id = 'community-media'
  and exists (select 1 from public.community_media m where m.path = storage.objects.name)
);
create policy community_media_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'community-media'
  and exists (select 1 from public.community_media m where m.path = storage.objects.name
              and m.uploaded_by = (select auth.uid()) and m.status = 'pending')
);
create policy community_media_remove on storage.objects for delete to authenticated using (
  bucket_id = 'community-media'
  and exists (select 1 from public.community_media m where m.path = storage.objects.name
              and m.uploaded_by = (select auth.uid()) and m.post_id is null)
);

-- Systemjob: verwaiste Medien (Beitrag gelöscht, nie veröffentlicht nach 24 h) entfernen; Pfade für den Speicher zurückgeben
create or replace function public.claim_stale_community_media(p_limit int default 200)
returns table (path text) language plpgsql security definer set search_path = '' as $$
begin
  return query
    delete from public.community_media m where m.id in (
      select x.id from public.community_media x
      where x.detached_at is not null or (x.post_id is null and x.created_at < now() - interval '24 hours')
      order by x.created_at limit least(greatest(p_limit, 1), 1000)
    ) returning m.path;
end $$;
revoke execute on function public.claim_stale_community_media(int) from public, anon, authenticated;
grant execute on function public.claim_stale_community_media(int) to service_role;
