-- Nachrichten: Direktchats (Kunde ↔ zuständige Coaches), Gruppenchats, Ankündigungskanäle.
-- Grundsätze:
--   * Zugriff ausschließlich über aktive Mitgliedschaft in der Unterhaltung (kein Zugriff für Super-Admins).
--   * Team-Mitglieder brauchen zusätzlich 'messages.use'; in Direktchats zusätzlich Zugriff auf den Kunden
--     (bei Coach-Wechsel endet der Zugriff automatisch).
--   * Bearbeiten/Löschen nur über RPCs nach festen Regeln (Absender, 24 h; Inhaber moderiert).
--   * Anhänge liegen privat im Bucket client-files unter <org>/conversations/<conversation>/<id>.<ext>.

create type public.conversation_kind as enum ('direct', 'group', 'announcement');
create type public.message_kind as enum ('text', 'voice', 'image', 'video', 'file', 'system');
create type public.message_link_type as enum ('workout_program', 'nutrition_plan', 'checkin');

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.conversation_kind not null,
  title text check (char_length(title) between 1 and 120),
  client_id uuid references public.clients (id) on delete cascade,
  read_receipts boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  archived_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'direct') = (client_id is not null)),
  check (kind = 'direct' or title is not null)
);
create unique index conversations_direct_client on public.conversations (client_id) where kind = 'direct';
create index conversations_org_last_idx on public.conversations (organization_id, last_message_at desc nulls last);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  client_id uuid references public.clients (id) on delete cascade,
  -- Anzeigename als Momentaufnahme (Kunden sehen keine Profile anderer Personen)
  display_name text not null check (char_length(display_name) between 1 and 120),
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id) where left_at is null;

-- Lesestand separat, damit Lesebestätigungen pro Unterhaltung abschaltbar sind
create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  kind public.message_kind not null default 'text',
  body text check (char_length(body) <= 8000),
  file_id uuid,
  reply_to_id uuid references public.messages (id) on delete set null,
  link_type public.message_link_type,
  link_id uuid,
  system_key text check (system_key in ('welcome', 'away')),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check ((link_type is null) = (link_id is null)),
  check ((kind = 'system') = (system_key is not null)),
  check (deleted_at is not null or kind <> 'text' or char_length(btrim(body)) > 0)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

create table public.message_snippets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  -- null = für das ganze Team freigegeben
  owner_id uuid references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index message_snippets_org_idx on public.message_snippets (organization_id);
create trigger message_snippets_touch before update on public.message_snippets for each row execute function private.touch_updated_at();
create trigger message_snippets_protect before update on public.message_snippets for each row
  execute function private.protect_columns('id', 'organization_id', 'owner_id', 'created_at');

create table public.messaging_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  -- {"0":[{"from":"09:00","to":"17:00"}], …}; 0 = Montag; fehlender Tag = geschlossen; {} = immer erreichbar
  business_hours jsonb not null default '{}'::jsonb check (jsonb_typeof(business_hours) = 'object'),
  away_mode text not null default 'off' check (away_mode in ('off', 'outside_hours', 'always')),
  away_text text check (char_length(away_text) <= 1000),
  welcome_enabled boolean not null default false,
  welcome_text text check (char_length(welcome_text) <= 2000),
  updated_at timestamptz not null default now(),
  check (away_mode = 'off' or char_length(btrim(away_text)) > 0),
  check (not welcome_enabled or char_length(btrim(welcome_text)) > 0)
);
create trigger messaging_settings_touch before update on public.messaging_settings for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Zugriffsfunktionen
-- ---------------------------------------------------------------------
create or replace function private.is_conversation_member(p_conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    join public.organizations o on o.id = c.organization_id and o.status = 'active'
    join public.organization_members om on om.organization_id = c.organization_id and om.user_id = cm.user_id and om.status = 'active'
    where cm.conversation_id = p_conv and cm.user_id = (select auth.uid()) and cm.left_at is null
      and (
        (cm.client_id is not null and private.is_own_client(cm.client_id))
        or (cm.client_id is null and private.has_permission(c.organization_id, 'messages.use')
            and (c.kind <> 'direct' or private.can_staff_access_client(c.client_id)))
      )
  );
$$;

create or replace function private.can_post_message(p_conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_conversation_member(p_conv) and exists (
    select 1 from public.conversations c
    join public.conversation_members cm on cm.conversation_id = c.id and cm.user_id = (select auth.uid())
    where c.id = p_conv and c.archived_at is null and (c.kind <> 'announcement' or cm.role = 'admin')
  );
$$;

create or replace function private.is_conversation_admin(p_conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_conversation_member(p_conv) and exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conv and cm.user_id = (select auth.uid()) and cm.role = 'admin'
  );
$$;

create or replace function private.within_business_hours(p_org uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_hours jsonb;
  v_local timestamp;
  v_time time;
  v_slot jsonb;
begin
  select business_hours into v_hours from public.messaging_settings where organization_id = p_org;
  if v_hours is null or v_hours = '{}'::jsonb then return true; end if;
  v_local := now() at time zone coalesce((select timezone from public.organizations where id = p_org), 'Europe/Berlin');
  v_time := v_local::time;
  for v_slot in select * from jsonb_array_elements(coalesce(v_hours -> ((extract(isodow from v_local)::int - 1)::text), '[]'::jsonb)) loop
    if v_time >= (v_slot ->> 'from')::time and v_time < (v_slot ->> 'to')::time then return true; end if;
  end loop;
  return false;
end $$;

create or replace function private.member_display_name(p_user uuid, p_client uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select nullif(btrim(c.first_name || ' ' || coalesce(left(nullif(c.last_name, ''), 1) || '.', '')), '')
       from public.clients c where c.id = p_client),
    (select coalesce(nullif(p.display_name, ''), nullif(p.full_name, '')) from public.profiles p where p.id = p_user),
    'Team'
  );
$$;

-- ---------------------------------------------------------------------
-- Private Dateiablage: Chat-Anhänge
-- ---------------------------------------------------------------------
alter table public.files alter column client_id drop not null;
alter table public.files add column conversation_id uuid references public.conversations (id) on delete cascade;
alter table public.files drop constraint files_check;
alter table public.files add constraint files_scope_path check (
  (client_id is not null and conversation_id is null
    and path like organization_id::text || '/' || client_id::text || '/' || purpose::text || '/' || id::text || '.%')
  or (client_id is null and conversation_id is not null and purpose = 'message'
    and path like organization_id::text || '/conversations/' || conversation_id::text || '/' || id::text || '.%')
);
create index files_conversation_idx on public.files (conversation_id) where conversation_id is not null;
alter table public.messages add constraint messages_file_fk foreign key (file_id) references public.files (id) on delete set null;

create or replace function private.check_file_scope()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null then
    if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
      raise exception 'client_org_mismatch' using errcode = '23514';
    end if;
  elsif not exists (select 1 from public.conversations c where c.id = new.conversation_id and c.organization_id = new.organization_id) then
    raise exception 'conversation_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger files_client_org on public.files;
create trigger files_scope_org before insert on public.files for each row execute function private.check_file_scope();
drop trigger files_protect on public.files;
create trigger files_protect before update on public.files for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'conversation_id', 'uploaded_by', 'purpose', 'bucket', 'path', 'mime_type', 'size_bytes', 'created_at');

create or replace function private.can_see_file_scope(p_client uuid, p_conv uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when p_client is not null then private.is_own_client(p_client) or private.can_staff_access_client(p_client)
    else private.is_conversation_member(p_conv)
  end;
$$;

create or replace function private.can_read_file(p_file uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.files f
    where f.id = p_file and private.can_see_file_scope(f.client_id, f.conversation_id)
  );
$$;

drop policy files_select on public.files;
create policy files_select on public.files for select to authenticated using (
  private.can_see_file_scope(client_id, conversation_id)
);
drop policy files_insert on public.files;
create policy files_insert on public.files for insert to authenticated with check (
  uploaded_by = (select auth.uid())
  and status = 'pending'
  and case
    when client_id is not null then private.is_own_client(client_id) or private.can_staff_access_client(client_id)
    else private.can_post_message(conversation_id)
  end
);

drop policy client_files_read on storage.objects;
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and private.can_see_file_scope(f.client_id, f.conversation_id)
  )
);

-- ---------------------------------------------------------------------
-- Trigger: Nachrichten prüfen, Zeitstempel, Abwesenheitsnotiz
-- ---------------------------------------------------------------------
create or replace function private.message_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_file public.files;
  v_ok boolean;
begin
  select organization_id into new.organization_id from public.conversations where id = new.conversation_id;
  -- Systemnachrichten werden nur von Systemfunktionen erzeugt (dort ist auth.role() nicht 'authenticated' relevant)
  if new.kind = 'system' then
    if auth.role() = 'authenticated' and new.sender_id is not null then
      raise exception 'system_message_forbidden' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages r where r.id = new.reply_to_id and r.conversation_id = new.conversation_id
  ) then
    raise exception 'reply_invalid' using errcode = '23514';
  end if;

  if new.kind = 'text' then
    if new.file_id is not null then raise exception 'file_not_allowed' using errcode = '23514'; end if;
  else
    select * into v_file from public.files f where f.id = new.file_id;
    if v_file.id is null or v_file.conversation_id is distinct from new.conversation_id
       or v_file.uploaded_by is distinct from new.sender_id or v_file.status <> 'ready'
       or exists (select 1 from public.messages m where m.file_id = new.file_id) then
      raise exception 'file_not_allowed' using errcode = '23514';
    end if;
    v_ok := case new.kind
      when 'image' then v_file.mime_type like 'image/%'
      when 'voice' then v_file.mime_type like 'audio/%'
      when 'video' then v_file.mime_type like 'video/%'
      when 'file' then v_file.mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      else false end;
    if not v_ok then raise exception 'file_kind_mismatch' using errcode = '23514'; end if;
  end if;

  if new.link_type is not null then
    v_ok := case new.link_type
      when 'workout_program' then private.can_read_program(new.link_id)
      when 'nutrition_plan' then private.can_read_nutrition_plan(new.link_id)
      when 'checkin' then exists (select 1 from public.checkins c where c.id = new.link_id and private.can_access_client(c.client_id))
    end;
    if not coalesce(v_ok, false) then raise exception 'link_not_allowed' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages for each row execute function private.message_before_insert();

create or replace function private.message_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_conv public.conversations;
  v_settings public.messaging_settings;
  v_sender_is_client boolean;
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  if new.sender_id is not null then
    insert into public.conversation_reads (conversation_id, user_id, last_read_at)
    values (new.conversation_id, new.sender_id, new.created_at)
    on conflict (conversation_id, user_id) do update set last_read_at = greatest(public.conversation_reads.last_read_at, excluded.last_read_at);
  end if;
  if new.kind = 'system' then return null; end if;

  -- Abwesenheitsnotiz: nur auf Kundennachrichten im Direktchat, höchstens alle 12 Stunden
  select * into v_conv from public.conversations where id = new.conversation_id;
  if v_conv.kind <> 'direct' then return null; end if;
  select cm.client_id is not null into v_sender_is_client
    from public.conversation_members cm where cm.conversation_id = new.conversation_id and cm.user_id = new.sender_id;
  if not coalesce(v_sender_is_client, false) then return null; end if;
  select * into v_settings from public.messaging_settings where organization_id = v_conv.organization_id;
  if v_settings.organization_id is null or v_settings.away_mode = 'off' then return null; end if;
  if v_settings.away_mode = 'outside_hours' and private.within_business_hours(v_conv.organization_id) then return null; end if;
  if exists (select 1 from public.messages m where m.conversation_id = new.conversation_id and m.system_key = 'away'
             and m.created_at > now() - interval '12 hours') then
    return null;
  end if;
  insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, system_key, created_at)
  values (gen_random_uuid(), new.conversation_id, v_conv.organization_id, null, 'system', v_settings.away_text, 'away', clock_timestamp());
  return null;
end $$;
create trigger messages_after_insert after insert on public.messages for each row execute function private.message_after_insert();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.messages enable row level security;
alter table public.message_snippets enable row level security;
alter table public.messaging_settings enable row level security;

create policy conversations_select on public.conversations for select to authenticated using (private.is_conversation_member(id));
create policy conversation_members_select on public.conversation_members for select to authenticated using (private.is_conversation_member(conversation_id));
create policy conversation_reads_select on public.conversation_reads for select to authenticated using (
  private.is_conversation_member(conversation_id) and (
    user_id = (select auth.uid())
    or exists (select 1 from public.conversations c where c.id = conversation_id and c.read_receipts)
  )
);
create policy messages_select on public.messages for select to authenticated using (private.is_conversation_member(conversation_id));
create policy messages_insert on public.messages for insert to authenticated with check (
  sender_id = (select auth.uid())
  and kind <> 'system'
  and edited_at is null and deleted_at is null
  and private.can_post_message(conversation_id)
);
-- Kein UPDATE/DELETE für API-Rollen: Bearbeiten/Löschen über RPCs

create policy message_snippets_select on public.message_snippets for select to authenticated using (
  private.has_permission(organization_id, 'messages.use') and (owner_id is null or owner_id = (select auth.uid()))
);
create policy message_snippets_insert on public.message_snippets for insert to authenticated with check (
  private.has_permission(organization_id, 'messages.use')
  and (owner_id = (select auth.uid()) or (owner_id is null and private.has_permission(organization_id, 'organization.manage')))
);
create policy message_snippets_update on public.message_snippets for update to authenticated using (
  private.has_permission(organization_id, 'messages.use')
  and (owner_id = (select auth.uid()) or (owner_id is null and private.has_permission(organization_id, 'organization.manage')))
);
create policy message_snippets_delete on public.message_snippets for delete to authenticated using (
  private.has_permission(organization_id, 'messages.use')
  and (owner_id = (select auth.uid()) or (owner_id is null and private.has_permission(organization_id, 'organization.manage')))
);

create policy messaging_settings_select on public.messaging_settings for select to authenticated using (private.has_permission(organization_id, 'messages.use'));
create policy messaging_settings_insert on public.messaging_settings for insert to authenticated with check (private.has_permission(organization_id, 'organization.manage'));
create policy messaging_settings_update on public.messaging_settings for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage'))
  with check (private.has_permission(organization_id, 'organization.manage'));

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function private.add_conversation_member(p_conv uuid, p_user uuid, p_client uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.conversation_members (conversation_id, user_id, organization_id, role, client_id, display_name)
  select p_conv, p_user, c.organization_id, p_role, p_client, private.member_display_name(p_user, p_client)
  from public.conversations c where c.id = p_conv
  on conflict (conversation_id, user_id) do update set left_at = null, joined_at = case
    when public.conversation_members.left_at is null then public.conversation_members.joined_at else now() end;
end $$;

-- Direktchat eines Kunden öffnen/anlegen (Kunde selbst oder Team mit Kundenzugriff + messages.use).
-- Fügt den Kunden, alle zugewiesenen Coaches und ggf. den Aufrufenden hinzu.
create or replace function public.ensure_direct_conversation(p_client uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_client public.clients;
  v_conv uuid;
  v_is_client boolean;
  v_new boolean := false;
  v_welcome text;
begin
  select * into v_client from public.clients where id = p_client;
  if v_client.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  v_is_client := private.is_own_client(p_client);
  if not v_is_client and not private.can_staff_client_perm(p_client, 'messages.use') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_client.user_id is null then raise exception 'client_no_account' using errcode = '23514'; end if;

  select id into v_conv from public.conversations where client_id = p_client and kind = 'direct';
  if v_conv is null then
    v_conv := gen_random_uuid();
    insert into public.conversations (id, organization_id, kind, client_id, created_by)
    values (v_conv, v_client.organization_id, 'direct', p_client, auth.uid());
    v_new := true;
  end if;

  if not exists (select 1 from public.conversation_members where conversation_id = v_conv and user_id = v_client.user_id and left_at is null) then
    perform private.add_conversation_member(v_conv, v_client.user_id, p_client, 'member');
  end if;
  perform private.add_conversation_member(v_conv, m.user_id, null, 'admin')
  from public.coach_client_assignments a
  join public.organization_members m on m.id = a.member_id and m.status = 'active'
  where a.client_id = p_client
    and not exists (select 1 from public.conversation_members x where x.conversation_id = v_conv and x.user_id = m.user_id and x.left_at is null);
  if not v_is_client and not exists (select 1 from public.conversation_members where conversation_id = v_conv and user_id = auth.uid() and left_at is null) then
    perform private.add_conversation_member(v_conv, auth.uid(), null, 'admin');
  end if;

  if v_new then
    select welcome_text into v_welcome from public.messaging_settings
    where organization_id = v_client.organization_id and welcome_enabled;
    if v_welcome is not null then
      insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, system_key)
      values (gen_random_uuid(), v_conv, v_client.organization_id, null, 'system', v_welcome, 'welcome');
    end if;
  end if;
  return v_conv;
end $$;

-- Gruppenchat oder Ankündigungskanal anlegen (Team mit messages.use)
create or replace function public.create_group_conversation(
  p_org uuid, p_kind public.conversation_kind, p_title text, p_client_ids uuid[], p_staff_ids uuid[]
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_conv uuid := gen_random_uuid();
  v_id uuid;
  v_user uuid;
begin
  if not private.is_org_staff(p_org) or not private.has_permission(p_org, 'messages.use') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind not in ('group', 'announcement') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_title)), 0) not between 1 and 120 then raise exception 'invalid_title' using errcode = '22023'; end if;
  if coalesce(array_length(p_client_ids, 1), 0) + coalesce(array_length(p_staff_ids, 1), 0) = 0 then
    raise exception 'members_required' using errcode = '22023';
  end if;
  if coalesce(array_length(p_client_ids, 1), 0) + coalesce(array_length(p_staff_ids, 1), 0) > 500 then
    raise exception 'too_many_members' using errcode = '22023';
  end if;

  insert into public.conversations (id, organization_id, kind, title, created_by)
  values (v_conv, p_org, p_kind, btrim(p_title), auth.uid());
  perform private.add_conversation_member(v_conv, auth.uid(), null, 'admin');

  foreach v_id in array coalesce(p_client_ids, '{}') loop
    select c.user_id into v_user from public.clients c
    where c.id = v_id and c.organization_id = p_org and c.archived_at is null and c.user_id is not null
      and private.can_staff_access_client(c.id);
    if v_user is null then raise exception 'client_not_allowed' using errcode = '42501'; end if;
    perform private.add_conversation_member(v_conv, v_user, v_id, 'member');
  end loop;
  foreach v_id in array coalesce(p_staff_ids, '{}') loop
    if not exists (select 1 from public.organization_members m where m.organization_id = p_org and m.user_id = v_id
                   and m.status = 'active' and m.role not in ('client', 'prospect')) then
      raise exception 'member_not_allowed' using errcode = '42501';
    end if;
    if v_id <> auth.uid() then perform private.add_conversation_member(v_conv, v_id, null, 'member'); end if;
  end loop;
  return v_conv;
end $$;

-- Gruppe verwalten: Titel, Archiv, Lesebestätigungen (nur Admins der Unterhaltung)
create or replace function public.update_conversation(p_conv uuid, p_title text, p_archived boolean, p_read_receipts boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_conversation_admin(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.conversations set
    title = case when kind = 'direct' or p_title is null then title else btrim(p_title) end,
    archived_at = case when p_archived is null then archived_at when p_archived then coalesce(archived_at, now()) else null end,
    read_receipts = coalesce(p_read_receipts, read_receipts)
  where id = p_conv;
end $$;

create or replace function public.add_conversation_members(p_conv uuid, p_client_ids uuid[], p_staff_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_conv public.conversations;
  v_id uuid;
  v_user uuid;
begin
  select * into v_conv from public.conversations where id = p_conv;
  if v_conv.kind = 'direct' or not private.is_conversation_admin(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  foreach v_id in array coalesce(p_client_ids, '{}') loop
    select c.user_id into v_user from public.clients c
    where c.id = v_id and c.organization_id = v_conv.organization_id and c.user_id is not null and private.can_staff_access_client(c.id);
    if v_user is null then raise exception 'client_not_allowed' using errcode = '42501'; end if;
    perform private.add_conversation_member(p_conv, v_user, v_id, 'member');
  end loop;
  foreach v_id in array coalesce(p_staff_ids, '{}') loop
    if not exists (select 1 from public.organization_members m where m.organization_id = v_conv.organization_id and m.user_id = v_id
                   and m.status = 'active' and m.role not in ('client', 'prospect')) then
      raise exception 'member_not_allowed' using errcode = '42501';
    end if;
    perform private.add_conversation_member(p_conv, v_id, null, 'member');
  end loop;
end $$;

-- Mitglied entfernen (Admin) bzw. Gruppe verlassen (selbst). Direktchats verwalten sich über Zuweisungen.
create or replace function public.remove_conversation_member(p_conv uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select kind from public.conversations where id = p_conv) = 'direct' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user <> auth.uid() and not private.is_conversation_admin(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_user = auth.uid() and not private.is_conversation_member(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.conversation_members set left_at = now() where conversation_id = p_conv and user_id = p_user and left_at is null;
end $$;

-- Bearbeiten: nur eigene Textnachrichten, innerhalb von 24 Stunden
create or replace function public.edit_message(p_message uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_msg public.messages;
begin
  select * into v_msg from public.messages where id = p_message;
  if v_msg.id is null or not private.is_conversation_member(v_msg.conversation_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_msg.sender_id is distinct from auth.uid() or v_msg.kind <> 'text' or v_msg.deleted_at is not null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_msg.created_at < now() - interval '24 hours' then raise exception 'edit_window_closed' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_body)), 0) not between 1 and 8000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  update public.messages set body = p_body, edited_at = now() where id = p_message;
end $$;

-- Löschen (weich): Absender innerhalb von 24 Stunden; Organisationsinhaber jederzeit (Moderation).
-- Gibt die ID eines verknüpften Anhangs zurück, damit der Server ihn aus dem Speicher entfernen kann.
create or replace function public.delete_message(p_message uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_msg public.messages;
begin
  select * into v_msg from public.messages where id = p_message;
  if v_msg.id is null or not private.is_conversation_member(v_msg.conversation_id) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_msg.deleted_at is not null then return null; end if;
  if not (
    (v_msg.sender_id = auth.uid() and v_msg.created_at >= now() - interval '24 hours')
    or private.has_org_role(v_msg.organization_id, array['owner']::public.org_role[])
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.messages set deleted_at = now(), body = null, file_id = null, link_type = null, link_id = null
  where id = p_message;
  perform private.write_audit(v_msg.organization_id, 'message.deleted', 'message', p_message::text, '{}'::jsonb);
  return v_msg.file_id;
end $$;

create or replace function public.mark_conversation_read(p_conv uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_conversation_member(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at) values (p_conv, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = now();
end $$;

create or replace function public.set_conversation_muted(p_conv uuid, p_muted boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_conversation_member(p_conv) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.conversation_members set muted = p_muted where conversation_id = p_conv and user_id = auth.uid();
end $$;

-- Ungelesene Nachrichten je Unterhaltung des Aufrufenden (RLS greift, security invoker)
create or replace function public.my_unread_counts()
returns table (conversation_id uuid, unread bigint) language sql stable set search_path = '' as $$
  select m.conversation_id, count(*)
  from public.messages m
  join public.conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = (select auth.uid()) and cm.left_at is null
  left join public.conversation_reads r on r.conversation_id = m.conversation_id and r.user_id = (select auth.uid())
  where m.created_at > coalesce(r.last_read_at, cm.joined_at - interval '1 second')
    and m.sender_id is distinct from (select auth.uid())
    and m.deleted_at is null
  group by m.conversation_id;
$$;

revoke execute on function public.ensure_direct_conversation(uuid) from anon, public;
revoke execute on function public.create_group_conversation(uuid, public.conversation_kind, text, uuid[], uuid[]) from anon, public;
revoke execute on function public.update_conversation(uuid, text, boolean, boolean) from anon, public;
revoke execute on function public.add_conversation_members(uuid, uuid[], uuid[]) from anon, public;
revoke execute on function public.remove_conversation_member(uuid, uuid) from anon, public;
revoke execute on function public.edit_message(uuid, text) from anon, public;
revoke execute on function public.delete_message(uuid) from anon, public;
revoke execute on function public.mark_conversation_read(uuid) from anon, public;
revoke execute on function public.set_conversation_muted(uuid, boolean) from anon, public;
revoke execute on function public.my_unread_counts() from anon, public;
grant execute on function public.ensure_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(uuid, public.conversation_kind, text, uuid[], uuid[]) to authenticated;
grant execute on function public.update_conversation(uuid, text, boolean, boolean) to authenticated;
grant execute on function public.add_conversation_members(uuid, uuid[], uuid[]) to authenticated;
grant execute on function public.remove_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.set_conversation_muted(uuid, boolean) to authenticated;
grant execute on function public.my_unread_counts() to authenticated;

grant execute on all functions in schema private to authenticated;

-- Echtzeit: neue Nachrichten (Realtime respektiert RLS)
alter publication supabase_realtime add table public.messages;
