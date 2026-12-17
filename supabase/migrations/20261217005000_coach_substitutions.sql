-- Coach-Vertretung (Urlaub/Krankheit): Ein Teammitglied übernimmt für einen festen Zeitraum Chat und/oder
-- Check-ins der Kunden eines abwesenden Coaches.
-- Grundsätze:
--   * Nur innerhalb derselben Organisation (gleicher Verantwortlicher, keine Daten über Mandantengrenzen).
--   * Begrenzter Zugriff: nur Stammdatenzeile des Kunden (Name), Direktchat und Check-ins (inkl. Check-in-Dateien).
--     Training, Ernährung, Fortschritt, Notizen, Zahlungen usw. bleiben gesperrt (keine Änderung an
--     can_staff_access_client/can_staff_client_perm).
--   * Zugriff gilt nur im Zeitraum (starts_at <= now() < ends_at) und endet automatisch.
--   * Anlegen/Beenden nur per RPC (Tarif-Funktion "team"), Audit-Log ohne Inhaltsdaten.

create table public.coach_substitutions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  absent_member_id uuid not null references public.organization_members (id) on delete cascade,
  substitute_member_id uuid not null references public.organization_members (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  cover_chat boolean not null default true,
  cover_checkins boolean not null default true,
  notify_clients boolean not null default true,
  -- Hinweise des Coaches an die Vertretung (z. B. „Anna: Knie schonen“) – nur für beide sichtbar
  briefing text check (char_length(briefing) <= 2000),
  -- Übergabe der Vertretung an den Coach nach der Rückkehr
  handover_note text check (char_length(handover_note) <= 4000),
  cancelled_at timestamptz,
  -- Vertretung wurde zu Beginn in die Direktchats aufgenommen
  chats_joined_at timestamptz,
  closed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at <= starts_at + interval '92 days'),
  check (absent_member_id <> substitute_member_id),
  check (cover_chat or cover_checkins)
);
create index coach_substitutions_org_idx on public.coach_substitutions (organization_id, starts_at desc);
create index coach_substitutions_sub_idx on public.coach_substitutions (substitute_member_id) where cancelled_at is null;
create index coach_substitutions_absent_idx on public.coach_substitutions (absent_member_id) where cancelled_at is null;
-- Ein Coach hat zu jedem Zeitpunkt höchstens eine Vertretung
alter table public.coach_substitutions add constraint coach_substitutions_no_overlap exclude using gist (
  absent_member_id with =, tstzrange(starts_at, ends_at) with &&
) where (cancelled_at is null);
create trigger coach_substitutions_touch before update on public.coach_substitutions for each row execute function private.touch_updated_at();
-- Demo-Zugang per Link: keine Vertretungen anlegen (würde Hinweise an Demo-Kunden schreiben)
create trigger demo_guard before insert on public.coach_substitutions for each row execute function private.block_demo_session();

alter table public.coach_substitutions enable row level security;
-- Lesen: beteiligte Personen und Teamverwaltung; Schreiben nur über RPCs
create policy coach_substitutions_select on public.coach_substitutions for select to authenticated using (
  private.has_permission(organization_id, 'team.manage')
  or exists (select 1 from public.organization_members m
             where m.id in (absent_member_id, substitute_member_id) and m.user_id = (select auth.uid()) and m.status = 'active')
);

-- ---------------------------------------------------------------------
-- Zugriffsfunktion: vertritt der Aufrufende gerade einen Coach dieses Kunden?
-- p_scope: 'chat' | 'checkins' | null (= irgendein Bereich)
-- ---------------------------------------------------------------------
create or replace function private.covers_client(p_client uuid, p_scope text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.coach_substitutions s
    join public.organization_members sm on sm.id = s.substitute_member_id and sm.user_id = (select auth.uid()) and sm.status = 'active'
    join public.coach_client_assignments a on a.member_id = s.absent_member_id and a.client_id = p_client
    where s.cancelled_at is null and s.starts_at <= now() and now() < s.ends_at
      and (p_scope is null or (p_scope = 'chat' and s.cover_chat) or (p_scope = 'checkins' and s.cover_checkins))
      and case p_scope
        when 'chat' then private.has_permission(s.organization_id, 'messages.use')
        when 'checkins' then private.has_permission(s.organization_id, 'checkins.manage')
        else private.has_permission(s.organization_id, 'messages.use') or private.has_permission(s.organization_id, 'checkins.manage')
      end
      and private.org_has_feature(s.organization_id, 'team')
  );
$$;

-- Zugriffsart des Aufrufenden auf einen Kunden (für die Oberfläche): 'full' | 'cover' | null
create or replace function public.client_access_mode(p_client uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when private.can_staff_access_client(p_client) then 'full'
    when private.covers_client(p_client, null) then 'cover'
    else null end;
$$;
revoke execute on function public.client_access_mode(uuid) from anon, public;
grant execute on function public.client_access_mode(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Bestehende Policies/Funktionen um den Vertretungszugriff erweitern
-- ---------------------------------------------------------------------
-- Kundenstammzeile (Name für Chat/Check-in-Liste)
drop policy clients_select on public.clients;
create policy clients_select on public.clients for select to authenticated using (
  user_id = (select auth.uid())
  or private.has_permission(organization_id, 'clients.view_all')
  or (private.has_permission(organization_id, 'clients.view_assigned') and private.is_assigned_to_me(id))
  or private.covers_client(id, null)
);

-- Chat: Mitgliedschaft im Direktchat zählt auch während einer aktiven Vertretung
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
            and (c.kind <> 'direct' or private.can_staff_access_client(c.client_id) or private.covers_client(c.client_id, 'chat')))
      )
  );
$$;

-- Direktchat öffnen: zusätzlich für die aktive Vertretung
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
  if not v_is_client and not private.can_staff_client_perm(p_client, 'messages.use') and not private.covers_client(p_client, 'chat') then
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

-- Check-ins
drop policy checkins_select on public.checkins;
create policy checkins_select on public.checkins for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins')
);
drop policy checkins_update on public.checkins;
create policy checkins_update on public.checkins for update to authenticated
  using (private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins'))
  with check (private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins'));
drop policy checkin_answers_select on public.checkin_answers;
create policy checkin_answers_select on public.checkin_answers for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins')
);
drop policy checkin_attachments_select on public.checkin_attachments;
create policy checkin_attachments_select on public.checkin_attachments for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins')
);
drop policy checkin_feedback_select on public.checkin_feedback;
create policy checkin_feedback_select on public.checkin_feedback for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins')
);
drop policy checkin_feedback_insert on public.checkin_feedback;
create policy checkin_feedback_insert on public.checkin_feedback for insert to authenticated with check (
  author_id = (select auth.uid()) and (private.can_staff_client_perm(client_id, 'checkins.manage') or private.covers_client(client_id, 'checkins'))
);

-- Dateien: nur Check-in-Anhänge und Check-in-Feedback zusätzlich für die Vertretung
drop policy files_select on public.files;
create policy files_select on public.files for select to authenticated using (
  case when library_item_id is not null then private.can_read_library_file(library_item_id, id)
  else (
    private.can_see_file_scope(client_id, conversation_id)
    and (purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(id, client_id, uploaded_by))
    and (purpose::text <> 'lab_report' or private.own_health(client_id, 'lab') or private.has_health_share(client_id, 'lab'))
  ) or (client_id is not null and purpose::text in ('checkin', 'checkin_feedback') and private.covers_client(client_id, 'checkins')) end
);
drop policy client_files_read on storage.objects;
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and case when f.library_item_id is not null then private.can_read_library_file(f.library_item_id, f.id)
      else (
        private.can_see_file_scope(f.client_id, f.conversation_id)
        and (f.purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(f.id, f.client_id, f.uploaded_by))
        and (f.purpose::text <> 'lab_report' or private.own_health(f.client_id, 'lab') or private.has_health_share(f.client_id, 'lab'))
      ) or (f.client_id is not null and f.purpose::text in ('checkin', 'checkin_feedback') and private.covers_client(f.client_id, 'checkins')) end
  )
);

-- Hinweis an Kunden im Chat als Systemnachricht
alter table public.messages drop constraint messages_system_key_check;
alter table public.messages add constraint messages_system_key_check check (system_key in ('welcome', 'away', 'automation', 'substitute'));

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
-- Direktchats der betroffenen Kunden: fehlende anlegen, Vertretung aufnehmen (p_join, erst ab Beginn)
-- und optional den Hinweis an die Kunden schreiben. p_notice: {"de": "...", "en": "...", "tr": "..."}
create or replace function private.substitution_join_chats(p_sub uuid, p_notice jsonb, p_join boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  s public.coach_substitutions;
  v_sub_user uuid;
  r record;
  v_conv uuid;
  v_text text;
  v_count integer := 0;
begin
  select * into s from public.coach_substitutions where id = p_sub;
  select user_id into v_sub_user from public.organization_members where id = s.substitute_member_id;
  for r in
    select c.id as client_id, c.user_id, c.organization_id, coalesce(p.locale, 'de') as locale
    from public.coach_client_assignments a
    join public.clients c on c.id = a.client_id and c.user_id is not null and c.archived_at is null
    left join public.profiles p on p.id = c.user_id
    where a.member_id = s.absent_member_id
  loop
    select id into v_conv from public.conversations where client_id = r.client_id and kind = 'direct';
    if v_conv is null then
      v_conv := gen_random_uuid();
      insert into public.conversations (id, organization_id, kind, client_id, created_by)
      values (v_conv, r.organization_id, 'direct', r.client_id, auth.uid());
      perform private.add_conversation_member(v_conv, r.user_id, r.client_id, 'member');
      perform private.add_conversation_member(v_conv, m.user_id, null, 'admin')
      from public.coach_client_assignments a2
      join public.organization_members m on m.id = a2.member_id and m.status = 'active'
      where a2.client_id = r.client_id;
    end if;
    if p_join and v_sub_user is not null then
      perform private.add_conversation_member(v_conv, v_sub_user, null, 'admin');
    end if;
    if s.notify_clients and p_notice is not null then
      v_text := left(btrim(coalesce(p_notice ->> r.locale, p_notice ->> 'de', '')), 1000);
      if v_text <> '' then
        insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, system_key)
        values (gen_random_uuid(), v_conv, r.organization_id, null, 'system', v_text, 'substitute');
      end if;
    end if;
    v_count := v_count + 1;
  end loop;
  if p_join then update public.coach_substitutions set chats_joined_at = now() where id = p_sub; end if;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function public.create_substitution(
  p_org uuid, p_absent_member uuid, p_substitute_member uuid, p_starts_at timestamptz, p_ends_at timestamptz,
  p_cover_chat boolean, p_cover_checkins boolean, p_notify_clients boolean, p_briefing text, p_notice jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_absent public.organization_members;
  v_sub public.organization_members;
  v_my_member uuid;
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not private.org_has_feature(p_org, 'team') then raise exception 'feature_not_in_plan' using errcode = '42501'; end if;
  select id into v_my_member from public.organization_members where organization_id = p_org and user_id = auth.uid() and status = 'active';
  if p_absent_member is distinct from v_my_member and not private.has_permission(p_org, 'team.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_absent from public.organization_members where id = p_absent_member and organization_id = p_org and status = 'active';
  select * into v_sub from public.organization_members where id = p_substitute_member and organization_id = p_org and status = 'active';
  if v_absent.id is null or v_sub.id is null or v_absent.role in ('client', 'prospect') or v_sub.role in ('client', 'prospect') then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if not coalesce(p_cover_chat, false) and not coalesce(p_cover_checkins, false) then raise exception 'invalid_scope' using errcode = '22023'; end if;
  if (coalesce(p_cover_chat, false) and not private.user_has_permission(p_org, v_sub.user_id, 'messages.use'))
     or (coalesce(p_cover_checkins, false) and not private.user_has_permission(p_org, v_sub.user_id, 'checkins.manage')) then
    raise exception 'substitute_lacks_permission' using errcode = '22023';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at <= now()
     or p_ends_at > p_starts_at + interval '92 days' or p_starts_at > now() + interval '365 days' then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  if char_length(coalesce(p_briefing, '')) > 2000 then raise exception 'invalid_input' using errcode = '22023'; end if;
  if exists (select 1 from public.coach_substitutions s where s.absent_member_id = p_absent_member and s.cancelled_at is null
             and tstzrange(s.starts_at, s.ends_at) && tstzrange(p_starts_at, p_ends_at)) then
    raise exception 'overlap' using errcode = '23P01';
  end if;
  -- Kein Vertretungs-Ring: wer im Zeitraum selbst vertreten wird, kann nicht vertreten
  if exists (select 1 from public.coach_substitutions s where s.absent_member_id = p_substitute_member and s.cancelled_at is null
             and tstzrange(s.starts_at, s.ends_at) && tstzrange(p_starts_at, p_ends_at)) then
    raise exception 'substitute_absent' using errcode = '22023';
  end if;

  insert into public.coach_substitutions (id, organization_id, absent_member_id, substitute_member_id, starts_at, ends_at,
    cover_chat, cover_checkins, notify_clients, briefing, created_by)
  values (v_id, p_org, p_absent_member, p_substitute_member, p_starts_at, p_ends_at,
    coalesce(p_cover_chat, false), coalesce(p_cover_checkins, false), coalesce(p_notify_clients, false),
    nullif(btrim(coalesce(p_briefing, '')), ''), auth.uid());

  -- Hinweis an die Kunden sofort (Vorankündigung), Aufnahme in die Chats erst ab Beginn
  if coalesce(p_cover_chat, false) and (p_starts_at <= now() or coalesce(p_notify_clients, false)) then
    perform private.substitution_join_chats(v_id, case when coalesce(p_notify_clients, false) then p_notice end, p_starts_at <= now());
  end if;
  perform private.notify(v_sub.user_id, p_org, 'client', 'coach.substitution_assigned', '{}'::jsonb, '/app/vertretung', 'sub:' || v_id);
  perform private.write_audit(p_org, 'substitution.created', 'coach_substitution', v_id::text,
    jsonb_build_object('chat', coalesce(p_cover_chat, false), 'checkins', coalesce(p_cover_checkins, false)));
  return v_id;
end $$;

-- Beenden: geplante Vertretung wird storniert, laufende endet sofort
create or replace function public.end_substitution(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.coach_substitutions;
begin
  select * into s from public.coach_substitutions where id = p_id;
  if s.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not (private.has_permission(s.organization_id, 'team.manage')
          or exists (select 1 from public.organization_members m where m.id = s.absent_member_id and m.user_id = auth.uid() and m.status = 'active')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if s.cancelled_at is not null or s.ends_at <= now() then return; end if;
  if s.starts_at > now() then
    update public.coach_substitutions set cancelled_at = now() where id = p_id;
    -- Vorankündigung an die Kunden zurückziehen (wird im Chat als gelöscht angezeigt)
    update public.messages m set deleted_at = now()
    from public.conversations cv
    where m.conversation_id = cv.id and cv.kind = 'direct' and m.system_key = 'substitute' and m.deleted_at is null
      and m.created_at between s.created_at and s.created_at + interval '5 minutes'
      and exists (select 1 from public.coach_client_assignments a where a.client_id = cv.client_id and a.member_id = s.absent_member_id);
  else
    update public.coach_substitutions set ends_at = greatest(now(), starts_at + interval '1 second') where id = p_id;
  end if;
  perform private.close_substitution(p_id);
  perform private.write_audit(s.organization_id, 'substitution.ended', 'coach_substitution', p_id::text, '{}'::jsonb);
end $$;

-- Übergabe-Notiz der Vertretung (während und bis 14 Tage nach dem Zeitraum)
create or replace function public.save_substitution_handover(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.coach_substitutions;
begin
  select * into s from public.coach_substitutions where id = p_id;
  if s.id is null or not exists (select 1 from public.organization_members m where m.id = s.substitute_member_id and m.user_id = auth.uid() and m.status = 'active') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if s.cancelled_at is not null or s.starts_at > now() or now() > s.ends_at + interval '14 days' then raise exception 'not_editable' using errcode = '22023'; end if;
  if char_length(coalesce(p_note, '')) > 4000 then raise exception 'invalid_input' using errcode = '22023'; end if;
  update public.coach_substitutions set handover_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
end $$;

-- Abschluss: Vertretung verlässt die Chats (sofern sie nicht selbst zuständig ist) und der Coach erhält eine Benachrichtigung
create or replace function private.close_substitution(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.coach_substitutions;
  v_sub_user uuid;
  v_absent_user uuid;
begin
  select * into s from public.coach_substitutions where id = p_id for update;
  if s.id is null or s.closed_at is not null then return; end if;
  select user_id into v_sub_user from public.organization_members where id = s.substitute_member_id;
  select user_id into v_absent_user from public.organization_members where id = s.absent_member_id;
  update public.conversation_members cm set left_at = now()
  from public.conversations c
  where cm.conversation_id = c.id and c.kind = 'direct' and cm.user_id = v_sub_user and cm.left_at is null and cm.client_id is null
    and exists (select 1 from public.coach_client_assignments a where a.client_id = c.client_id and a.member_id = s.absent_member_id)
    and not exists (select 1 from public.coach_client_assignments a where a.client_id = c.client_id and a.member_id = s.substitute_member_id)
    and not private.user_has_permission(s.organization_id, v_sub_user, 'clients.view_all')
    -- eine weitere laufende Vertretung für denselben Kunden behält den Zugang
    and not exists (select 1 from public.coach_substitutions o
                    join public.coach_client_assignments a on a.member_id = o.absent_member_id and a.client_id = c.client_id
                    where o.id <> s.id and o.substitute_member_id = s.substitute_member_id and o.cancelled_at is null
                      and o.cover_chat and o.starts_at <= now() and now() < o.ends_at);
  update public.coach_substitutions set closed_at = now() where id = p_id;
  if s.cancelled_at is null and v_absent_user is not null then
    perform private.notify(v_absent_user, s.organization_id, 'client', 'coach.substitution_ended', '{}'::jsonb, '/app/vertretung', 'subend:' || p_id);
  end if;
end $$;

-- Systemjob: begonnene Vertretungen in die Chats aufnehmen, abgelaufene abschließen
create or replace function public.process_substitutions()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_count integer := 0;
begin
  for r in select id from public.coach_substitutions where cover_chat and chats_joined_at is null and cancelled_at is null
           and starts_at <= now() and now() < ends_at limit 500 loop
    perform private.substitution_join_chats(r.id, null, true);
    v_count := v_count + 1;
  end loop;
  for r in select id from public.coach_substitutions where closed_at is null and (cancelled_at is not null or ends_at <= now()) limit 500 loop
    perform private.close_substitution(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Vertretung öffnet ihre Übersicht: laufende Vertretungen sofort in die Chats aufnehmen (statt auf den Systemjob zu warten)
create or replace function public.activate_my_substitutions()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select s.id from public.coach_substitutions s
           join public.organization_members m on m.id = s.substitute_member_id and m.user_id = auth.uid() and m.status = 'active'
           where s.cover_chat and s.chats_joined_at is null and s.cancelled_at is null and s.starts_at <= now() and now() < s.ends_at
             and private.org_has_feature(s.organization_id, 'team') loop
    perform private.substitution_join_chats(r.id, null, true);
  end loop;
end $$;

-- Übersicht für die Vertretung: betreute Kunden einer Vertretung mit offenen Check-ins und ungelesenen Nachrichten
create or replace function public.substitution_clients(p_id uuid)
returns table (client_id uuid, first_name text, last_name text, conversation_id uuid, open_checkins integer, unread integer)
language plpgsql stable security definer set search_path = '' as $$
declare s public.coach_substitutions; v_active boolean;
begin
  select * into s from public.coach_substitutions where id = p_id;
  if s.id is null or not exists (select 1 from public.organization_members m where m.id = s.substitute_member_id and m.user_id = auth.uid() and m.status = 'active') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_active := s.cancelled_at is null and s.starts_at <= now() and now() < s.ends_at and private.org_has_feature(s.organization_id, 'team');
  if not v_active then return; end if;
  return query
    select c.id, c.first_name, c.last_name,
      case when s.cover_chat then (select cv.id from public.conversations cv where cv.client_id = c.id and cv.kind = 'direct') end,
      case when s.cover_checkins then (select count(*)::int from public.checkins k where k.client_id = c.id and k.status = 'submitted') else 0 end,
      case when s.cover_chat then (
        select count(*)::int from public.messages m
        join public.conversations cv on cv.id = m.conversation_id and cv.client_id = c.id and cv.kind = 'direct'
        left join public.conversation_reads r on r.conversation_id = cv.id and r.user_id = auth.uid()
        where m.created_at > coalesce(r.last_read_at, s.starts_at) and m.sender_id is distinct from auth.uid()
          and m.deleted_at is null and m.kind <> 'system') else 0 end
    from public.coach_client_assignments a
    join public.clients c on c.id = a.client_id and c.archived_at is null
    where a.member_id = s.absent_member_id
    order by c.first_name, c.last_name;
end $$;

-- Rückblick für den Coach: was die Vertretung im Zeitraum erledigt hat (nur Zahlen)
create or replace function public.substitution_summary(p_id uuid)
returns table (messages_sent integer, checkins_reviewed integer, feedback_given integer)
language plpgsql stable security definer set search_path = '' as $$
declare s public.coach_substitutions; v_sub_user uuid; v_until timestamptz;
begin
  select * into s from public.coach_substitutions where id = p_id;
  if s.id is null or not (private.has_permission(s.organization_id, 'team.manage')
     or exists (select 1 from public.organization_members m where m.id in (s.absent_member_id, s.substitute_member_id) and m.user_id = auth.uid() and m.status = 'active')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select user_id into v_sub_user from public.organization_members where id = s.substitute_member_id;
  v_until := least(s.ends_at, coalesce(s.cancelled_at, s.ends_at), now());
  return query select
    (select count(*)::int from public.messages m join public.conversations cv on cv.id = m.conversation_id and cv.kind = 'direct'
      join public.coach_client_assignments a on a.client_id = cv.client_id and a.member_id = s.absent_member_id
      where m.sender_id = v_sub_user and m.created_at >= s.starts_at and m.created_at < v_until),
    (select count(*)::int from public.checkins k join public.coach_client_assignments a on a.client_id = k.client_id and a.member_id = s.absent_member_id
      where k.reviewed_by = v_sub_user and k.reviewed_at >= s.starts_at and k.reviewed_at < v_until),
    (select count(*)::int from public.checkin_feedback f join public.coach_client_assignments a on a.client_id = f.client_id and a.member_id = s.absent_member_id
      where f.author_id = v_sub_user and f.created_at >= s.starts_at and f.created_at < v_until);
end $$;

revoke execute on function public.create_substitution(uuid, uuid, uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, jsonb) from anon, public;
revoke execute on function public.end_substitution(uuid) from anon, public;
revoke execute on function public.save_substitution_handover(uuid, text) from anon, public;
revoke execute on function public.substitution_clients(uuid) from anon, public;
revoke execute on function public.activate_my_substitutions() from anon, public;
revoke execute on function public.substitution_summary(uuid) from anon, public;
revoke execute on function public.process_substitutions() from anon, public, authenticated;
grant execute on function public.create_substitution(uuid, uuid, uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, jsonb) to authenticated;
grant execute on function public.end_substitution(uuid) to authenticated;
grant execute on function public.save_substitution_handover(uuid, text) to authenticated;
grant execute on function public.substitution_clients(uuid) to authenticated;
grant execute on function public.activate_my_substitutions() to authenticated;
grant execute on function public.substitution_summary(uuid) to authenticated;
grant execute on function public.process_substitutions() to service_role;
grant execute on function private.covers_client(uuid, text) to authenticated;
revoke all on function private.substitution_join_chats(uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function private.close_substitution(uuid) from public, anon, authenticated;
