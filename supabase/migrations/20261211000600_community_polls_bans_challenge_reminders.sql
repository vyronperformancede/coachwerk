-- =====================================================================
-- Erweiterung §10/§11 (Ergänzung): Umfragen, Sperrfunktion, Challenge-Erinnerungen
-- =====================================================================

-- Team darf nur Kunden sperren
create or replace function private.is_org_staff_user(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organization_members m where m.organization_id = p_org and m.user_id = p_user and m.role <> 'client');
$$;

-- Sperrfunktion: gesperrte Kunden können Community-Bereiche nicht mehr lesen oder beschreiben
create table public.community_bans (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
alter table public.community_bans enable row level security;
create policy community_bans_staff on public.community_bans for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage'))
  with check (private.has_permission(organization_id, 'clients.manage') and not private.is_org_staff_user(organization_id, user_id));


-- Betroffene sehen ihre eigene Sperre (Hinweis in der App)
create policy community_bans_own on public.community_bans for select to authenticated using (user_id = (select auth.uid()));

-- Moderation sieht Anzeigenamen (für Sperrliste)
create policy community_profiles_staff_select on public.community_profiles for select to authenticated
  using (private.has_permission(organization_id, 'clients.manage'));

create or replace function private.can_read_space(p_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.community_spaces s
    where s.id = p_space and s.archived_at is null and (
      private.is_org_staff(s.organization_id)
      or (private.my_client_id(s.organization_id) is not null
          and exists (select 1 from public.community_profiles p where p.organization_id = s.organization_id and p.user_id = (select auth.uid()))
          and not exists (select 1 from public.community_bans b where b.organization_id = s.organization_id and b.user_id = (select auth.uid()))
          and (s.group_id is null or private.is_group_member(s.group_id)))
    )
  );
$$;

-- Umfragen: an einen Beitrag gebunden, angelegt vom Autor des Beitrags
create table public.community_polls (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.community_posts (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 200),
  options text[] not null check (cardinality(options) between 2 and 6),
  multiple boolean not null default false,
  closes_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.community_poll_votes (
  poll_id uuid not null references public.community_polls (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  option_idx int not null check (option_idx between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id, option_idx)
);

create or replace function private.poll_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p public.community_posts; q public.community_polls;
begin
  if tg_table_name = 'community_polls' then
    select * into p from public.community_posts where id = new.post_id;
    if p.id is null or p.author_id is distinct from (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
    if exists (select 1 from unnest(new.options) o where char_length(btrim(o)) not between 1 and 100) then raise exception 'invalid_options' using errcode = '23514'; end if;
    new.organization_id := p.organization_id;
    return new;
  end if;
  select * into q from public.community_polls where id = new.poll_id;
  if q.id is null then raise exception 'unknown_poll' using errcode = '22023'; end if;
  select * into p from public.community_posts where id = q.post_id;
  if not private.can_read_space(p.space_id) or p.hidden_at is not null then raise exception 'forbidden' using errcode = '42501'; end if;
  if q.closes_at is not null and q.closes_at <= now() then raise exception 'poll_closed' using errcode = 'P0001'; end if;
  if new.option_idx >= cardinality(q.options) then raise exception 'invalid_option' using errcode = '23514'; end if;
  if not q.multiple and exists (select 1 from public.community_poll_votes v where v.poll_id = q.id and v.user_id = new.user_id) then
    raise exception 'already_voted' using errcode = '23505';
  end if;
  new.organization_id := q.organization_id;
  new.user_id := (select auth.uid());
  return new;
end $$;
create trigger community_polls_guard before insert on public.community_polls for each row execute function private.poll_guard();
create trigger community_poll_votes_guard before insert on public.community_poll_votes for each row execute function private.poll_guard();

alter table public.community_polls enable row level security;
alter table public.community_poll_votes enable row level security;
create policy community_polls_select on public.community_polls for select to authenticated using (
  exists (select 1 from public.community_posts p where p.id = post_id)
);
create policy community_polls_insert on public.community_polls for insert to authenticated with check (
  exists (select 1 from public.community_posts p where p.id = post_id and p.author_id = (select auth.uid()))
);
create policy community_polls_update on public.community_polls for update to authenticated using (
  exists (select 1 from public.community_posts p where p.id = post_id and (p.author_id = (select auth.uid()) or private.can_moderate_space(p.space_id)))
) with check (
  exists (select 1 from public.community_posts p where p.id = post_id and (p.author_id = (select auth.uid()) or private.can_moderate_space(p.space_id)))
);
create trigger community_polls_protect before update on public.community_polls
  for each row execute function private.protect_columns('post_id', 'organization_id', 'question', 'options', 'multiple', 'created_at');
-- Stimmen: jede Person sieht nur die eigenen; Ergebnisse nur aggregiert über poll_results
create policy community_poll_votes_own on public.community_poll_votes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.poll_results(p_poll uuid)
returns table (option_idx int, votes int, mine boolean)
language sql stable security definer set search_path = '' as $$
  select i - 1, (select count(*)::int from public.community_poll_votes v where v.poll_id = q.id and v.option_idx = i - 1),
    exists (select 1 from public.community_poll_votes v where v.poll_id = q.id and v.option_idx = i - 1 and v.user_id = (select auth.uid()))
  from public.community_polls q join public.community_posts p on p.id = q.post_id
  cross join generate_series(1, cardinality(q.options)) i
  where q.id = p_poll and private.can_read_space(p.space_id)
  order by i;
$$;
revoke all on function public.poll_results(uuid) from public, anon;
grant execute on function public.poll_results(uuid) to authenticated;

-- Challenges: Hinweis beim Start an alle berechtigten Kunden, Erinnerung 2 Tage vor Ende, automatisches Beenden
create or replace function private.challenge_started_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and old.status = 'draft' then
    perform private.notify(c.user_id, c.organization_id, 'training', 'client.challenge_started', '{}'::jsonb,
      '/kunde/challenges/' || new.id, 'challenge-start:' || new.id || ':' || c.id)
    from public.clients c
    where c.organization_id = new.organization_id and c.user_id is not null and c.archived_at is null
      and c.status not in ('archived', 'cancelled', 'prospect')
      and (new.group_id is null or exists (select 1 from public.client_group_members m join public.client_groups g on g.id = m.group_id
                                           where m.group_id = new.group_id and m.client_id = c.id and g.client_visible));
  end if;
  return null;
end $$;
create trigger challenges_started_notify after update of status on public.challenges for each row execute function private.challenge_started_notify();

create or replace function public.process_challenges()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ended int; v_reminded int;
begin
  update public.challenges c set status = 'ended'
  where c.status = 'active' and c.ends_on < (now() at time zone private.org_tz(c.organization_id))::date;
  get diagnostics v_ended = row_count;
  with due as (
    select c.id, c.organization_id, p.client_id, x.user_id
    from public.challenges c
    join public.challenge_participants p on p.challenge_id = c.id
    join public.clients x on x.id = p.client_id and x.user_id is not null
    where c.status = 'active' and c.ends_on - (now() at time zone private.org_tz(c.organization_id))::date = 2
  )
  select count(*) into v_reminded from (
    select private.notify(d.user_id, d.organization_id, 'training', 'client.challenge_ending', '{}'::jsonb,
      '/kunde/challenges/' || d.id, 'challenge-ending:' || d.id || ':' || d.client_id)
    from due d
  ) s;
  return jsonb_build_object('ended', v_ended, 'reminded', v_reminded);
end $$;
revoke all on function public.process_challenges() from public, anon, authenticated;
grant execute on function public.process_challenges() to service_role;

grant execute on all functions in schema private to authenticated;
