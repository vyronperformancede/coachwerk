-- =====================================================================
-- Trainings-Werkzeuge: eigene Übungsvideos der Coaches + Übungsalternativen je Organisation
-- Grundsätze:
--   * Eigener privater Bucket 'exercise-videos' (Pfad <org>/<übung>/<id>.<ext>), Auslieferung nur über Signed URLs.
--   * Sichtbar für alle Mitglieder der Organisation (Team und Kunden), sobald der Upload geprüft ist ('ready').
--   * Hochladen/Löschen nur mit Recht exercises.manage; auch für Bibliotheksübungen (eigenes Video der Organisation).
--   * Upload direkt in den Speicher (Vercel-Grenze 4,5 MB), Typprüfung per Magic Bytes serverseitig vor 'ready'.
--   * Videos zählen zum Videospeicher-Kontingent des Tarifs (wie Videoanalyse und Bildschirmaufnahmen).
--   * Mehrere Videos je Übung sind kurzzeitig möglich (Ersetzen): die App zeigt das neueste und löscht ältere nach dem Upload.
--   * Alternativen: jede Organisation pflegt eigene Paare, auch für Bibliotheksübungen.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-videos', 'exercise-videos', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

alter table public.exercise_media
  add column mime_type text check (mime_type is null or mime_type in ('video/mp4', 'video/webm', 'video/quicktime')),
  add column size_bytes bigint check (size_bytes is null or (size_bytes > 0 and size_bytes <= 52428800)),
  add column status text not null default 'ready' check (status in ('pending', 'ready')),
  add column uploaded_by uuid references auth.users (id) on delete set null;
-- Hochgeladene Videos: Pfad passt zu Organisation und Übung, Größe und Typ bekannt
alter table public.exercise_media add constraint exercise_media_upload_check check (
  storage_path is null or (
    kind = 'video' and organization_id is not null and mime_type is not null and size_bytes is not null
    and storage_path like organization_id::text || '/' || exercise_id::text || '/' || id::text || '.%'
    and char_length(storage_path) <= 300
  )
);
create unique index exercise_media_storage_path_key on public.exercise_media (storage_path) where storage_path is not null;
create index exercise_media_pending_idx on public.exercise_media (created_at) where status = 'pending';

create or replace function private.exercise_media_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e jsonb; used bigint;
begin
  if tg_op = 'INSERT' then
    -- Übung muss aus der Bibliothek oder aus derselben Organisation stammen
    if new.organization_id is not null and not exists (
      select 1 from public.exercises x where x.id = new.exercise_id and (x.organization_id is null or x.organization_id = new.organization_id)) then
      raise exception 'exercise_org_mismatch' using errcode = '23514';
    end if;
    if new.storage_path is not null then
      if coalesce((select auth.role()), '') <> 'service_role' then
        new.uploaded_by := (select auth.uid());
        new.status := 'pending';
        -- Missbrauchsschutz: höchstens 30 Uploads je Person und Stunde
        if (select count(*) from public.exercise_media m where m.uploaded_by = new.uploaded_by and m.created_at > now() - interval '1 hour') >= 30 then
          raise exception 'rate_limited' using errcode = '54000';
        end if;
        -- Videospeicher des Tarifs (zählt mit Videoanalyse und Bildschirmaufnahmen)
        e := private.org_entitlements(new.organization_id);
        if not coalesce((e ->> 'unlimitedVideoStorage')::boolean, false) then
          used := private.org_video_bytes(new.organization_id);
          if used + new.size_bytes > coalesce((e ->> 'videoStorageMb')::bigint, 0) * 1024 * 1024 then
            raise exception 'plan_limit_video' using errcode = '54000';
          end if;
        end if;
        -- Gesamtspeicher des Tarifs (Dateien + Übungsvideos)
        if not coalesce((e ->> 'unlimitedStorage')::boolean, false) then
          used := coalesce((select sum(size_bytes) from public.files where organization_id = new.organization_id), 0)
                + coalesce((select sum(m.size_bytes) from public.exercise_media m where m.organization_id = new.organization_id and m.storage_path is not null), 0);
          if used + new.size_bytes > coalesce((e ->> 'storageMb')::bigint, 0) * 1024 * 1024 then
            raise exception 'plan_limit_storage' using errcode = '54000';
          end if;
        end if;
      end if;
    else
      new.status := 'ready';
    end if;
    new.created_at := now();
    return new;
  end if;
  -- Nach dem Anlegen darf nur der Status von 'pending' auf 'ready' wechseln (und Titel/Reihenfolge)
  if coalesce((select auth.role()), '') = 'service_role' then return new; end if;
  if new.id <> old.id or new.exercise_id <> old.exercise_id or new.organization_id is distinct from old.organization_id
     or new.kind <> old.kind or new.storage_path is distinct from old.storage_path or new.url is distinct from old.url
     or new.mime_type is distinct from old.mime_type or new.size_bytes is distinct from old.size_bytes
     or new.uploaded_by is distinct from old.uploaded_by or new.created_at <> old.created_at
     or (old.status = 'ready' and new.status = 'pending') then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger exercise_media_guard before insert or update on public.exercise_media for each row execute function private.exercise_media_guard();

-- Belegter Videospeicher einer Organisation (Dateien + eigene Übungsvideos)
create or replace function private.org_video_bytes(p_org uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(size_bytes) from public.files where organization_id = p_org and purpose::text in ('video_analysis', 'screen_recording')), 0)
       + coalesce((select sum(size_bytes) from public.exercise_media where organization_id = p_org and storage_path is not null), 0);
$$;

-- Dateilimit: Übungsvideos fließen in Video- und Gesamtspeicher ein
create or replace function private.enforce_storage_limit()
returns trigger language plpgsql as $$
declare e jsonb; used bigint;
begin
  -- auth.role() statt current_user: Limits gelten auch in RPCs, die ein Nutzer aufruft (z. B. Einladung annehmen, Lead umwandeln)
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if new.purpose::text in ('video_analysis', 'screen_recording') and not coalesce((e ->> 'unlimitedVideoStorage')::boolean, false) then
    used := private.org_video_bytes(new.organization_id);
    if used + new.size_bytes > coalesce((e ->> 'videoStorageMb')::bigint, 0) * 1024 * 1024 then
      raise exception 'plan_limit_video' using errcode = '54000';
    end if;
  end if;
  if (e ->> 'unlimitedStorage')::boolean then return new; end if;
  select coalesce(sum(size_bytes), 0) + coalesce((select sum(m.size_bytes) from public.exercise_media m
                                                  where m.organization_id = new.organization_id and m.storage_path is not null), 0)
    into used from public.files where organization_id = new.organization_id;
  if used + new.size_bytes > coalesce((e ->> 'storageMb')::bigint, 0) * 1024 * 1024 then
    raise exception 'plan_limit_storage' using errcode = '54000';
  end if;
  return new;
end $$;

-- Lesen: Kunden und Team sehen nur fertig geprüfte Uploads; die hochladende Person auch ihre offenen
drop policy exercise_media_select on public.exercise_media;
create policy exercise_media_select on public.exercise_media for select to authenticated using (
  organization_id is null
  or (private.is_org_member(organization_id) and (status = 'ready' or uploaded_by = (select auth.uid())))
);

-- ---------------------------------------------------------------------
-- Storage-Policies: Zugriff ausschließlich über exercise_media
-- ---------------------------------------------------------------------
create policy exercise_videos_read on storage.objects for select to authenticated using (
  bucket_id = 'exercise-videos'
  and exists (select 1 from public.exercise_media m where m.storage_path = storage.objects.name)
);
create policy exercise_videos_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'exercise-videos'
  and exists (select 1 from public.exercise_media m where m.storage_path = storage.objects.name
              and m.status = 'pending' and m.uploaded_by = (select auth.uid())
              and private.has_permission(m.organization_id, 'exercises.manage'))
);
create policy exercise_videos_remove on storage.objects for delete to authenticated using (
  bucket_id = 'exercise-videos'
  and exists (select 1 from public.exercise_media m where m.storage_path = storage.objects.name
              and private.has_permission(m.organization_id, 'exercises.manage'))
);

-- ---------------------------------------------------------------------
-- Übungsalternativen: Paare je Organisation (auch für Bibliotheksübungen)
-- ---------------------------------------------------------------------
alter table public.exercise_alternatives drop constraint exercise_alternatives_pkey;
alter table public.exercise_alternatives add column id uuid not null default gen_random_uuid() primary key;
alter table public.exercise_alternatives add column created_at timestamptz not null default now();
create unique index exercise_alternatives_pair_key on public.exercise_alternatives (exercise_id, alternative_id, organization_id) nulls not distinct;
create index exercise_alternatives_alt_idx on public.exercise_alternatives (alternative_id);

create or replace function private.exercise_alternative_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Beide Übungen müssen aus der Bibliothek oder aus derselben Organisation stammen
  if new.organization_id is not null and (
       not exists (select 1 from public.exercises x where x.id = new.exercise_id and (x.organization_id is null or x.organization_id = new.organization_id))
    or not exists (select 1 from public.exercises x where x.id = new.alternative_id and (x.organization_id is null or x.organization_id = new.organization_id))) then
    raise exception 'exercise_org_mismatch' using errcode = '23514';
  end if;
  if (select count(*) from public.exercise_alternatives a where a.exercise_id = new.exercise_id
        and a.organization_id is not distinct from new.organization_id) >= 20 then
    raise exception 'too_many_alternatives' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger exercise_alternatives_guard before insert on public.exercise_alternatives for each row execute function private.exercise_alternative_guard();
create trigger exercise_alternatives_protect before update on public.exercise_alternatives for each row
  execute function private.protect_columns('id', 'exercise_id', 'alternative_id', 'organization_id', 'created_at');

grant execute on all functions in schema private to authenticated;

-- Systemjob: nie fertiggestellte Video-Uploads (älter als 24 Stunden) entfernen
create or replace function public.claim_stale_exercise_videos(p_limit int default 200)
returns table (path text) language plpgsql security definer set search_path = '' as $$
begin
  return query
    delete from public.exercise_media m where m.id in (
      select x.id from public.exercise_media x
      where x.status = 'pending' and x.storage_path is not null and x.created_at < now() - interval '24 hours'
      order by x.created_at limit least(greatest(p_limit, 1), 1000)
    ) returning m.storage_path;
end $$;
revoke execute on function public.claim_stale_exercise_videos(int) from public, anon, authenticated;
grant execute on function public.claim_stale_exercise_videos(int) to service_role;
