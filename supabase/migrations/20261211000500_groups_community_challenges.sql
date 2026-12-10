-- =====================================================================
-- Erweiterung §9 Gruppencoaching, §10 Community, §11 Challenges
-- Grundsatz: Gesundheitsdaten einzelner Teilnehmer sind für andere Teilnehmer nie sichtbar.
-- Kunden sehen in Gruppen/Community nur Anzeigenamen, die sie selbst gewählt haben.
-- =====================================================================

-- Hilfsfunktionen -------------------------------------------------------
alter table public.client_groups add column description text check (char_length(description) <= 2000);
-- Für Mitglieder sichtbare Coaching-Gruppe (sonst reine interne Kategorie)
alter table public.client_groups add column client_visible boolean not null default false;

create or replace function private.my_client_id(p_org uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c
  join public.organizations o on o.id = c.organization_id and o.status = 'active'
  where c.organization_id = p_org and c.user_id = (select auth.uid()) and c.status not in ('archived', 'cancelled', 'prospect')
  limit 1;
$$;

create or replace function private.is_group_member(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.client_group_members m join public.clients c on c.id = m.client_id
    join public.client_groups g on g.id = m.group_id and g.client_visible
    where m.group_id = p_group and c.user_id = (select auth.uid()) and c.status not in ('archived', 'cancelled', 'prospect')
  );
$$;

-- §9 Gruppencoaching ----------------------------------------------------

create policy groups_select_member on public.client_groups for select to authenticated using (client_visible and private.is_group_member(id));
-- Kunden sehen nur ihre eigene Mitgliedschaft, nie die Liste der anderen Mitglieder
create policy cgm_select_own on public.client_group_members for select to authenticated using (private.is_own_client(client_id));

-- Anzahl Mitglieder ohne Namen (für die Kundenansicht)
create or replace function public.group_member_count(p_group uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when private.is_group_member(p_group) or exists (select 1 from public.client_groups g where g.id = p_group and private.is_org_staff(g.organization_id))
    then (select count(*)::int from public.client_group_members m where m.group_id = p_group) end;
$$;
revoke all on function public.group_member_count(uuid) from public, anon;
grant execute on function public.group_member_count(uuid) to authenticated;

create table public.group_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  group_id uuid not null references public.client_groups (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text check (char_length(location) <= 200),
  video_url text check (video_url is null or (video_url ~ '^https://' and char_length(video_url) <= 500)),
  cancelled_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
create index group_events_group_idx on public.group_events (group_id, starts_at);
create trigger group_events_touch before update on public.group_events for each row execute function private.touch_updated_at();
create trigger group_events_protect before update on public.group_events for each row
  execute function private.protect_columns('organization_id', 'group_id', 'created_by', 'created_at');

create or replace function private.group_event_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.client_groups g where g.id = new.group_id and g.organization_id = new.organization_id) then
    raise exception 'group_org_mismatch' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    perform private.notify(c.user_id, c.organization_id, 'appointment', 'client.group_event', jsonb_build_object('date', to_char(new.starts_at at time zone private.org_tz(new.organization_id), 'DD.MM.YYYY HH24:MI')),
      '/kunde/gruppen', 'group-event:' || new.id || ':' || c.id)
      from public.client_group_members m join public.clients c on c.id = m.client_id join public.client_groups g on g.id = m.group_id
      where m.group_id = new.group_id and g.client_visible and c.user_id is not null and c.status not in ('archived', 'cancelled', 'prospect');
  end if;
  return new;
end $$;
create trigger group_events_guard before insert or update on public.group_events for each row execute function private.group_event_guard();

alter table public.group_events enable row level security;
create policy group_events_select on public.group_events for select to authenticated using (private.is_org_staff(organization_id) or private.is_group_member(group_id));
create policy group_events_write on public.group_events for all to authenticated
  using (private.has_permission(organization_id, 'calendar.manage') or private.has_permission(organization_id, 'clients.manage'))
  with check (private.has_permission(organization_id, 'calendar.manage') or private.has_permission(organization_id, 'clients.manage'));

-- §10 Community ---------------------------------------------------------
create table public.community_spaces (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  -- Nur für Mitglieder dieser Gruppe (sonst alle Kunden mit Community-Profil)
  group_id uuid references public.client_groups (id) on delete cascade,
  -- all: alle schreiben · staff: nur das Team schreibt (Ankündigungen), Kunden kommentieren
  posting text not null default 'all' check (posting in ('all', 'staff')),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index community_spaces_org_idx on public.community_spaces (organization_id) where archived_at is null;

create table public.community_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  rules text not null check (char_length(rules) between 1 and 4000),
  updated_at timestamptz not null default now()
);

-- Freiwilliges Profil je Kunde: Anzeigename + Zustimmung zu den Regeln
create table public.community_profiles (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 40),
  accepted_rules_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  space_id uuid not null references public.community_spaces (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  author_is_staff boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  pinned boolean not null default false,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);
create index community_posts_space_idx on public.community_posts (space_id, pinned desc, created_at desc);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  post_id uuid not null references public.community_posts (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  author_is_staff boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index community_comments_post_idx on public.community_comments (post_id, created_at);

create table public.community_reactions (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('like', 'strong', 'fire', 'clap')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  post_id uuid references public.community_posts (id) on delete cascade,
  comment_id uuid references public.community_comments (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('spam', 'offensive', 'health', 'privacy', 'other')),
  note text check (char_length(note) <= 500),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create index community_reports_open_idx on public.community_reports (organization_id) where resolved_at is null;

-- Zugriff auf einen Bereich: Team der Organisation oder Kunde mit Community-Profil (und ggf. Gruppenmitgliedschaft)
create or replace function private.can_read_space(p_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.community_spaces s
    where s.id = p_space and s.archived_at is null and (
      private.is_org_staff(s.organization_id)
      or (private.my_client_id(s.organization_id) is not null
          and exists (select 1 from public.community_profiles p where p.organization_id = s.organization_id and p.user_id = (select auth.uid()))
          and (s.group_id is null or private.is_group_member(s.group_id)))
    )
  );
$$;
create or replace function private.can_moderate_space(p_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_spaces s where s.id = p_space and private.has_permission(s.organization_id, 'clients.manage'));
$$;

-- Autor-Snapshot (Anzeigename) und Schutz der Felder
create or replace function private.community_author()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_space uuid; v_staff boolean; v_name text;
begin
  if tg_table_name = 'community_posts' then v_space := new.space_id;
  else select p.space_id into v_space from public.community_posts p where p.id = new.post_id; end if;
  select s.organization_id into v_org from public.community_spaces s where s.id = v_space;
  if tg_op = 'INSERT' then
    if not private.can_read_space(v_space) then raise exception 'forbidden' using errcode = '42501'; end if;
    v_staff := private.is_org_staff(v_org);
    if tg_table_name = 'community_posts' and not v_staff and exists (select 1 from public.community_spaces s where s.id = v_space and s.posting = 'staff') then
      raise exception 'staff_only' using errcode = '42501';
    end if;
    if v_staff then select coalesce(nullif(btrim(pr.display_name), ''), nullif(btrim(pr.full_name), ''), 'Team') into v_name from public.profiles pr where pr.id = (select auth.uid());
    else select p.display_name into v_name from public.community_profiles p where p.organization_id = v_org and p.user_id = (select auth.uid()); end if;
    new.organization_id := v_org; new.author_id := (select auth.uid()); new.author_name := coalesce(v_name, 'Team'); new.author_is_staff := v_staff;
    new.hidden_at := null; new.created_at := now();
    if tg_table_name = 'community_posts' then new.pinned := v_staff and new.pinned; new.hidden_by := null; new.edited_at := null; end if;
    return new;
  end if;
  -- UPDATE: Autor ändert nur den Text, Moderation nur Sichtbarkeit/Anheften
  if new.organization_id <> old.organization_id or new.author_id is distinct from old.author_id or new.author_name <> old.author_name
    or new.author_is_staff <> old.author_is_staff or new.created_at <> old.created_at then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  if new.body <> old.body then
    if old.author_id is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
    if tg_table_name = 'community_posts' then new.edited_at := now(); end if;
  end if;
  if new.hidden_at is distinct from old.hidden_at and not private.can_moderate_space(v_space) then raise exception 'forbidden' using errcode = '42501'; end if;
  if tg_table_name = 'community_posts' then
    if (new.pinned <> old.pinned) and not private.can_moderate_space(v_space) then raise exception 'forbidden' using errcode = '42501'; end if;
    if new.hidden_at is distinct from old.hidden_at then new.hidden_by := case when new.hidden_at is null then null else (select auth.uid()) end; end if;
  end if;
  return new;
end $$;
create trigger community_posts_author before insert or update on public.community_posts for each row execute function private.community_author();
create trigger community_comments_author before insert or update on public.community_comments for each row execute function private.community_author();

create or replace function private.community_comment_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(p.author_id, p.organization_id, 'message', 'client.community_comment', '{}'::jsonb,
    '/kunde/community/' || p.space_id,
    'community-comment:' || p.id)
    from public.community_posts p
    where p.id = new.post_id and p.author_id is not null and p.author_id <> new.author_id and not p.author_is_staff;
  perform private.notify(p.author_id, p.organization_id, 'message', 'coach.community_comment', '{}'::jsonb, '/app/community/' || p.space_id, 'community-comment:' || p.id)
    from public.community_posts p
    where p.id = new.post_id and p.author_id is not null and p.author_id <> new.author_id and p.author_is_staff;
  return null;
end $$;
create trigger community_comments_notify after insert on public.community_comments for each row execute function private.community_comment_notify();

alter table public.community_spaces enable row level security;
alter table public.community_settings enable row level security;
alter table public.community_profiles enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_reactions enable row level security;
alter table public.community_reports enable row level security;

create policy community_spaces_select on public.community_spaces for select to authenticated using (
  private.is_org_staff(organization_id) or private.can_read_space(id)
);
create policy community_spaces_write on public.community_spaces for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

create policy community_settings_select on public.community_settings for select to authenticated using (
  private.is_org_staff(organization_id) or private.my_client_id(organization_id) is not null
);
create policy community_settings_write on public.community_settings for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

-- Profile: nur das eigene (Team sieht keine Liste mit Klarnamen-Zuordnung außerhalb der Kundenakte nötig)
create policy community_profiles_own on public.community_profiles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.my_client_id(organization_id) is not null);

create policy community_posts_select on public.community_posts for select to authenticated using (
  private.can_read_space(space_id) and (hidden_at is null or author_id = (select auth.uid()) or private.can_moderate_space(space_id))
);
create policy community_posts_insert on public.community_posts for insert to authenticated with check (private.can_read_space(space_id));
create policy community_posts_update on public.community_posts for update to authenticated
  using (author_id = (select auth.uid()) or private.can_moderate_space(space_id))
  with check (author_id = (select auth.uid()) or private.can_moderate_space(space_id));
create policy community_posts_delete on public.community_posts for delete to authenticated using (
  author_id = (select auth.uid()) or private.can_moderate_space(space_id)
);

create policy community_comments_select on public.community_comments for select to authenticated using (
  exists (select 1 from public.community_posts p where p.id = post_id)
  and (hidden_at is null or author_id = (select auth.uid()) or exists (select 1 from public.community_posts p where p.id = post_id and private.can_moderate_space(p.space_id)))
);
create policy community_comments_insert on public.community_comments for insert to authenticated with check (
  exists (select 1 from public.community_posts p where p.id = post_id and p.hidden_at is null)
);
create policy community_comments_update on public.community_comments for update to authenticated
  using (author_id = (select auth.uid()) or exists (select 1 from public.community_posts p where p.id = post_id and private.can_moderate_space(p.space_id)))
  with check (author_id = (select auth.uid()) or exists (select 1 from public.community_posts p where p.id = post_id and private.can_moderate_space(p.space_id)));
create policy community_comments_delete on public.community_comments for delete to authenticated using (
  author_id = (select auth.uid()) or exists (select 1 from public.community_posts p where p.id = post_id and private.can_moderate_space(p.space_id))
);

create policy community_reactions_select on public.community_reactions for select to authenticated using (
  exists (select 1 from public.community_posts p where p.id = post_id)
);
create policy community_reactions_write on public.community_reactions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.community_posts p where p.id = post_id and p.organization_id = community_reactions.organization_id));

create policy community_reports_insert on public.community_reports for insert to authenticated with check (
  reporter_id = (select auth.uid())
  and (exists (select 1 from public.community_posts p where p.id = post_id and p.organization_id = community_reports.organization_id)
    or exists (select 1 from public.community_comments c where c.id = comment_id and c.organization_id = community_reports.organization_id))
);
create policy community_reports_select on public.community_reports for select to authenticated using (
  reporter_id = (select auth.uid()) or private.has_permission(organization_id, 'clients.manage')
);
create policy community_reports_update on public.community_reports for update to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

-- §11 Challenges --------------------------------------------------------
-- Nur Aktivitätskennzahlen. Keine Wettbewerbe um Gewichtsverlust, Kalorienrestriktion, Medikamente o. Ä.
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  metric text not null check (metric in ('workouts', 'activity_minutes', 'steps', 'habit_checks', 'checkins', 'custom')),
  custom_unit text check (char_length(custom_unit) <= 30),
  target numeric(12, 2) check (target is null or (target > 0 and target < 100000000)),
  starts_on date not null,
  ends_on date not null,
  group_id uuid references public.client_groups (id) on delete set null,
  leaderboard text not null default 'anonymous' check (leaderboard in ('off', 'anonymous', 'names')),
  status text not null default 'draft' check (status in ('draft', 'active', 'ended')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 366),
  check ((metric = 'custom') = (custom_unit is not null))
);
create index challenges_org_idx on public.challenges (organization_id, status);
create trigger challenges_touch before update on public.challenges for each row execute function private.touch_updated_at();
create trigger challenges_protect before update on public.challenges for each row
  execute function private.protect_columns('organization_id', 'metric', 'created_by', 'created_at');

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 2 and 40),
  show_name boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, client_id)
);
create index challenge_participants_client_idx on public.challenge_participants (client_id);

create table public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  entry_date date not null,
  value numeric(10, 2) not null check (value > 0 and value <= 100000),
  created_at timestamptz not null default now(),
  unique (challenge_id, client_id, entry_date)
);

create or replace function private.challenge_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if c.id is null then raise exception 'unknown_challenge' using errcode = '22023'; end if;
  new.organization_id := c.organization_id;
  if not exists (select 1 from public.clients x where x.id = new.client_id and x.organization_id = c.organization_id) then raise exception 'client_org_mismatch' using errcode = '23514'; end if;
  if c.status <> 'active' and tg_op = 'INSERT' then raise exception 'challenge_not_active' using errcode = 'P0001'; end if;
  if c.group_id is not null and not exists (select 1 from public.client_group_members m where m.group_id = c.group_id and m.client_id = new.client_id) then
    raise exception 'not_in_group' using errcode = '42501';
  end if;
  if tg_table_name = 'challenge_entries' then
    if c.metric <> 'custom' then raise exception 'manual_entries_only_custom' using errcode = 'P0001'; end if;
    if new.entry_date < c.starts_on or new.entry_date > c.ends_on then raise exception 'outside_period' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = new.client_id) then raise exception 'not_participant' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger challenge_participants_guard before insert or update on public.challenge_participants for each row execute function private.challenge_guard();
create trigger challenge_entries_guard before insert or update on public.challenge_entries for each row execute function private.challenge_guard();

create or replace function private.can_see_challenge(p_challenge uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.challenges c where c.id = p_challenge and (
      private.is_org_staff(c.organization_id)
      or (c.status <> 'draft' and private.my_client_id(c.organization_id) is not null and (c.group_id is null or private.is_group_member(c.group_id)))
    )
  );
$$;

alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.challenge_entries enable row level security;

create policy challenges_select on public.challenges for select to authenticated using (private.can_see_challenge(id));
create policy challenges_write on public.challenges for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));
-- Teilnahme ist freiwillig und nur durch den Kunden selbst
create policy challenge_participants_select on public.challenge_participants for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy challenge_participants_own on public.challenge_participants for insert to authenticated with check (private.is_own_client(client_id) and private.can_see_challenge(challenge_id));
create policy challenge_participants_update on public.challenge_participants for update to authenticated using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy challenge_participants_delete on public.challenge_participants for delete to authenticated using (
  private.is_own_client(client_id) or private.has_permission(organization_id, 'clients.manage')
);
create policy challenge_entries_select on public.challenge_entries for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy challenge_entries_own on public.challenge_entries for all to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));

create or replace function private.challenge_value(p_challenge uuid, p_client uuid)
returns table (val numeric) language sql stable security definer set search_path = '' as $$
  with c as (select * from public.challenges where id = p_challenge),
  tz as (select private.org_tz(c.organization_id) as z, c.* from c)
  select case tz.metric
    when 'workouts' then (select count(*)::numeric from public.workout_sessions s where s.client_id = p_client and s.status = 'completed'
                          and (s.finished_at at time zone tz.z)::date between tz.starts_on and tz.ends_on)
    when 'activity_minutes' then (select coalesce(sum(a.duration_min), 0) from public.activities a where a.client_id = p_client and a.status = 'completed'
                          and a.performed_on between tz.starts_on and tz.ends_on)
    when 'steps' then (select coalesce(sum(m.value), 0) from public.body_measurements m where m.client_id = p_client and m.metric_key = 'steps'
                          and m.measured_on between tz.starts_on and tz.ends_on)
    when 'habit_checks' then (select count(*)::numeric from public.habit_logs h where h.client_id = p_client and (h.value is null or h.value > 0)
                          and h.log_date between tz.starts_on and tz.ends_on)
    when 'checkins' then (select count(*)::numeric from public.checkins k where k.client_id = p_client and k.submitted_at is not null
                          and k.due_date between tz.starts_on and tz.ends_on)
    else (select coalesce(sum(e.value), 0) from public.challenge_entries e where e.challenge_id = tz.id and e.client_id = p_client)
  end from tz;
$$;

-- Rangliste: Werte nur aus Aktivitätsdaten im Zeitraum; Namen nur für das Team oder wenn Teilnehmer sie freigeben
create or replace function public.challenge_leaderboard(p_challenge uuid)
returns table (rank int, label text, value numeric, is_me boolean, client_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare c public.challenges; v_staff boolean; v_me uuid;
begin
  select * into c from public.challenges where id = p_challenge;
  if c.id is null or not private.can_see_challenge(p_challenge) then return; end if;
  v_staff := private.is_org_staff(c.organization_id);
  v_me := private.my_client_id(c.organization_id);
  -- Kunden sehen die Rangliste nur, wenn aktiviert und sie selbst teilnehmen
  if not v_staff and (c.leaderboard = 'off' or not exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me)) then
    return query
      select null::int, null::text, coalesce((select v.val from private.challenge_value(c.id, v_me) v), 0), true, null::uuid
      where exists (select 1 from public.challenge_participants p where p.challenge_id = c.id and p.client_id = v_me);
    return;
  end if;
  return query
  with vals as (
    select p.client_id as cid, p.alias, p.show_name, coalesce((select v.val from private.challenge_value(c.id, p.client_id) v), 0) as val
    from public.challenge_participants p where p.challenge_id = c.id
  ), ranked as (
    select vals.*, (rank() over (order by vals.val desc))::int as rk, row_number() over (order by vals.val desc, vals.cid) as rn from vals
  )
  select r.rk,
    case when v_staff then r.alias
         when r.cid = v_me then r.alias
         when c.leaderboard = 'names' and r.show_name then r.alias
         else null end,
    r.val, r.cid = v_me,
    case when v_staff then r.cid else null end
  from ranked r order by r.rk, r.rn;
end $$;


revoke all on function public.challenge_leaderboard(uuid) from public, anon;
grant execute on function public.challenge_leaderboard(uuid) to authenticated;
grant execute on all functions in schema private to authenticated;
