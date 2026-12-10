-- =====================================================================
-- Erweiterung §4 Videoanalyse und §5 Bildschirmaufnahmen
-- Originalvideos bleiben unverändert (Datei in public.files); Markierungen, Kommentare und Audio werden getrennt gespeichert.
-- Keine automatische Bewegungs- oder medizinische Auswertung.
-- =====================================================================

create table public.video_analyses (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  video_file_id uuid not null references public.files (id) on delete cascade,
  compare_file_id uuid references public.files (id) on delete set null,
  -- requested: vom Kunden zur Analyse eingereicht · draft: in Bearbeitung · shared: an Kunden freigegeben
  status text not null default 'draft' check (status in ('requested', 'draft', 'shared')),
  client_note text check (char_length(client_note) <= 2000),
  summary text check (char_length(summary) <= 8000),
  shared_at timestamptz,
  seen_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index video_analyses_client_idx on public.video_analyses (client_id, created_at desc);
create index video_analyses_org_status_idx on public.video_analyses (organization_id, status);
create trigger video_analyses_touch before update on public.video_analyses for each row execute function private.touch_updated_at();
create trigger video_analyses_client_org before insert on public.video_analyses for each row execute function private.check_client_org();
create trigger video_analyses_protect before update on public.video_analyses for each row
  execute function private.protect_columns('organization_id', 'client_id', 'video_file_id', 'created_by', 'created_at');

-- Datei gehört zum Kunden, ist ein fertiges Video des richtigen Zwecks
create or replace function private.is_client_media(p_file uuid, p_client uuid, p_purpose text, p_mime_prefix text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files f
    where f.id = p_file and f.client_id = p_client and f.status = 'ready'
      and f.purpose::text = p_purpose and f.mime_type like p_mime_prefix || '%'
  );
$$;

create or replace function private.video_analysis_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_staff boolean := private.can_staff_client_perm(new.client_id, 'training.manage');
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    if not private.is_client_media(new.video_file_id, new.client_id, 'video_analysis', 'video/') then raise exception 'invalid_video' using errcode = '22023'; end if;
    if new.compare_file_id is not null and not private.is_client_media(new.compare_file_id, new.client_id, 'video_analysis', 'video/') then raise exception 'invalid_video' using errcode = '22023'; end if;
    if not v_staff then
      -- Kunde reicht ein eigenes Video zur Analyse ein
      if not private.is_own_client(new.client_id)
        or not exists (select 1 from public.files f where f.id = new.video_file_id and f.uploaded_by = (select auth.uid())) then
        raise exception 'forbidden' using errcode = '42501';
      end if;
      new.status := 'requested'; new.compare_file_id := null; new.summary := null; new.shared_at := null; new.seen_at := null;
      perform private.notify(m.user_id, new.organization_id, 'training', 'coach.video_request', '{}'::jsonb, '/app/videoanalyse/' || new.id, 'video-request:' || new.id)
        from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
        where a.client_id = new.client_id;
    else
      if new.status = 'shared' then new.status := 'draft'; end if;
      new.shared_at := null; new.seen_at := null;
    end if;
    return new;
  end if;

  if not v_staff then
    if not private.is_own_client(old.client_id) or old.status <> 'shared'
      or (to_jsonb(new) - 'seen_at' - 'updated_at') is distinct from (to_jsonb(old) - 'seen_at' - 'updated_at') then
      raise exception 'client_read_only' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.compare_file_id is distinct from old.compare_file_id and new.compare_file_id is not null
    and not private.is_client_media(new.compare_file_id, new.client_id, 'video_analysis', 'video/') then
    raise exception 'invalid_video' using errcode = '22023';
  end if;
  if new.client_note is distinct from old.client_note then raise exception 'protected_columns' using errcode = '42501'; end if;
  if new.status = 'requested' and old.status <> 'requested' then raise exception 'invalid_status_change' using errcode = 'P0001'; end if;
  if new.status = 'shared' and old.status <> 'shared' then
    new.shared_at := now(); new.seen_at := null;
    perform private.notify(c.user_id, c.organization_id, 'training', 'client.video_analysis', '{}'::jsonb, '/kunde/videos/analyse/' || new.id, 'video-analysis:' || new.id || ':' || extract(epoch from now())::bigint)
      from public.clients c where c.id = new.client_id and c.user_id is not null;
  elsif new.status <> 'shared' then
    new.shared_at := null;
  end if;
  return new;
end $$;
create trigger video_analyses_guard before insert or update on public.video_analyses for each row execute function private.video_analysis_guard();

create table public.video_annotations (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.video_analyses (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  track text not null default 'main' check (track in ('main', 'compare')),
  t_start numeric(9, 3) not null check (t_start >= 0 and t_start < 86400),
  t_end numeric(9, 3) check (t_end is null or t_end >= t_start),
  kind text not null check (kind in ('line', 'arrow', 'angle', 'circle', 'freehand', 'text', 'comment', 'audio')),
  -- Punkte relativ zur Videofläche: [[x, y], …] mit 0 ≤ x, y ≤ 1
  points jsonb not null default '[]'::jsonb check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) <= 400),
  color text not null default '#CFAE5A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  body text check (char_length(body) <= 2000),
  audio_file_id uuid references public.files (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index video_annotations_analysis_idx on public.video_annotations (analysis_id, t_start);

create or replace function private.video_annotation_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n int := jsonb_array_length(new.points);
begin
  select a.organization_id, a.client_id into new.organization_id, new.client_id from public.video_analyses a where a.id = new.analysis_id;
  if new.client_id is null then raise exception 'unknown_analysis' using errcode = '22023'; end if;
  if tg_op = 'INSERT' then new.created_by := (select auth.uid()); end if;
  if (new.kind in ('line', 'arrow') and n <> 2) or (new.kind = 'angle' and n <> 3) or (new.kind = 'circle' and n <> 2)
    or (new.kind = 'freehand' and n < 2) or (new.kind = 'text' and n <> 1) or (new.kind in ('comment', 'audio') and n <> 0) then
    raise exception 'invalid_points' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(new.points) p
    where jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> 2
      or jsonb_typeof(p -> 0) <> 'number' or jsonb_typeof(p -> 1) <> 'number'
      or (p ->> 0)::numeric not between 0 and 1 or (p ->> 1)::numeric not between 0 and 1) then
    raise exception 'invalid_points' using errcode = '22023';
  end if;
  if new.kind in ('text', 'comment') and coalesce(btrim(new.body), '') = '' then raise exception 'body_required' using errcode = '22023'; end if;
  if (new.kind = 'audio') <> (new.audio_file_id is not null) then raise exception 'audio_required' using errcode = '22023'; end if;
  if new.audio_file_id is not null and not private.is_client_media(new.audio_file_id, new.client_id, 'video_analysis', 'audio/') then
    raise exception 'invalid_audio' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger video_annotations_guard before insert or update on public.video_annotations for each row execute function private.video_annotation_guard();

create table public.screen_recordings (
  id uuid primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  file_id uuid not null references public.files (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  message text check (char_length(message) <= 4000),
  duration_s int check (duration_s between 1 and 3600),
  context_type text check (context_type in ('checkin', 'program', 'nutrition_plan')),
  context_id uuid,
  status text not null default 'draft' check (status in ('draft', 'sent')),
  sent_at timestamptz,
  seen_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((context_type is null) = (context_id is null))
);
create index screen_recordings_client_idx on public.screen_recordings (client_id, created_at desc);
create trigger screen_recordings_touch before update on public.screen_recordings for each row execute function private.touch_updated_at();
create trigger screen_recordings_client_org before insert on public.screen_recordings for each row execute function private.check_client_org();
create trigger screen_recordings_protect before update on public.screen_recordings for each row
  execute function private.protect_columns('organization_id', 'client_id', 'file_id', 'created_by', 'created_at');

create or replace function private.screen_recording_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    if not private.is_client_media(new.file_id, new.client_id, 'screen_recording', 'video/')
      or not exists (select 1 from public.files f where f.id = new.file_id and f.uploaded_by = (select auth.uid())) then
      raise exception 'invalid_video' using errcode = '22023';
    end if;
    new.status := 'draft'; new.sent_at := null; new.seen_at := null;
  elsif private.is_own_client(old.client_id) and not private.can_staff_access_client(old.client_id) then
    if old.status <> 'sent' or (to_jsonb(new) - 'seen_at' - 'updated_at') is distinct from (to_jsonb(old) - 'seen_at' - 'updated_at') then
      raise exception 'client_read_only' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.context_type = 'checkin' and not exists (select 1 from public.checkins x where x.id = new.context_id and x.client_id = new.client_id)
    or new.context_type = 'program' and not exists (select 1 from public.workout_programs x where x.id = new.context_id and x.organization_id = new.organization_id and (x.client_id is null or x.client_id = new.client_id))
    or new.context_type = 'nutrition_plan' and not exists (select 1 from public.nutrition_plans x where x.id = new.context_id and x.organization_id = new.organization_id and (x.client_id is null or x.client_id = new.client_id)) then
    raise exception 'invalid_context' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'sent' and new.status = 'draft' then raise exception 'invalid_status_change' using errcode = 'P0001'; end if;
    if new.status = 'sent' and old.status = 'draft' then
      new.sent_at := now();
      perform private.notify(c.user_id, c.organization_id, 'training', 'client.screen_recording', '{}'::jsonb, '/kunde/videos/' || new.id, 'screen-recording:' || new.id)
        from public.clients c where c.id = new.client_id and c.user_id is not null;
    end if;
  end if;
  return new;
end $$;
create trigger screen_recordings_guard before insert or update on public.screen_recordings for each row execute function private.screen_recording_guard();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.video_analyses enable row level security;
alter table public.video_annotations enable row level security;
alter table public.screen_recordings enable row level security;

create policy video_analyses_select on public.video_analyses for select to authenticated using (
  (private.is_own_client(client_id) and (status = 'shared' or created_by = (select auth.uid())))
  or private.can_staff_client_perm(client_id, 'training.manage')
);
create policy video_analyses_insert on public.video_analyses for insert to authenticated with check (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage')
);
create policy video_analyses_update on public.video_analyses for update to authenticated
  using (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'))
  with check (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'training.manage'));
create policy video_analyses_delete on public.video_analyses for delete to authenticated using (
  private.can_staff_client_perm(client_id, 'training.manage')
  or (private.is_own_client(client_id) and status = 'requested' and created_by = (select auth.uid()))
);

create policy video_annotations_select on public.video_annotations for select to authenticated using (
  private.can_staff_client_perm(client_id, 'training.manage')
  or (private.is_own_client(client_id) and exists (select 1 from public.video_analyses a where a.id = analysis_id and a.status = 'shared'))
);
create policy video_annotations_write on public.video_annotations for all to authenticated
  using (private.can_staff_client_perm(client_id, 'training.manage'))
  with check (private.can_staff_client_perm(client_id, 'training.manage'));

create policy screen_recordings_select on public.screen_recordings for select to authenticated using (
  (private.is_own_client(client_id) and status = 'sent') or private.can_staff_access_client(client_id)
);
create policy screen_recordings_insert on public.screen_recordings for insert to authenticated with check (
  private.can_staff_client_perm(client_id, 'checkins.manage') or private.can_coach_client(client_id)
);
create policy screen_recordings_update on public.screen_recordings for update to authenticated
  using (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.can_coach_client(client_id))
  with check (private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.can_coach_client(client_id));
create policy screen_recordings_delete on public.screen_recordings for delete to authenticated using (
  private.can_staff_client_perm(client_id, 'checkins.manage') or private.can_coach_client(client_id)
);

-- ---------------------------------------------------------------------
-- Dateizugriff: Kunden sehen Analyse-/Aufnahme-Dateien erst nach Freigabe (eigene Uploads immer)
-- ---------------------------------------------------------------------
create or replace function private.can_read_media(p_file uuid, p_client uuid, p_uploaded_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_staff_access_client(p_client)
    or p_uploaded_by = (select auth.uid())
    or exists (select 1 from public.video_analyses a where a.status = 'shared' and (a.video_file_id = p_file or a.compare_file_id = p_file) and private.is_own_client(a.client_id))
    or exists (select 1 from public.video_annotations n join public.video_analyses a on a.id = n.analysis_id
               where n.audio_file_id = p_file and a.status = 'shared' and private.is_own_client(a.client_id))
    or exists (select 1 from public.screen_recordings r where r.file_id = p_file and r.status = 'sent' and private.is_own_client(r.client_id));
$$;

drop policy files_select on public.files;
create policy files_select on public.files for select to authenticated using (
  case when library_item_id is not null then private.can_read_library_file(library_item_id, id)
  else private.can_see_file_scope(client_id, conversation_id)
    and (purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(id, client_id, uploaded_by)) end
);

drop policy client_files_read on storage.objects;
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and case when f.library_item_id is not null then private.can_read_library_file(f.library_item_id, f.id)
      else private.can_see_file_scope(f.client_id, f.conversation_id)
        and (f.purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(f.id, f.client_id, f.uploaded_by)) end
  )
);

grant execute on all functions in schema private to authenticated;
