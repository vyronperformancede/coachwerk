-- Paket „Gemeinsam“: Trainingspartner (Selbst-Tracker), Wochen-Liga mit Auf- und Abstieg (Kunden und Selbst-Tracker),
-- Coach-Matching-Quiz (optionaler „ab“-Preis im Coach-Steckbrief).
-- Partner und Liga sind Beziehungen zwischen Nutzern über Organisationen hinweg; Zugriff deshalb nur über RPCs,
-- die ausschließlich freigegebene Felder liefern (Spitzname/Kurzname, Punkte, Trainingssätze, keine Körper- oder Ernährungsdaten).

-- ---------------------------------------------------------------------
-- 1) Coach-Steckbrief: „ab … € pro Monat“ (für das Matching-Quiz)
-- ---------------------------------------------------------------------
alter table public.coach_listings add column price_from int check (price_from between 0 and 5000);

create or replace function private.listing_json(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('organizationId', o.id, 'name', o.name, 'city', o.city,
    'headline', l.headline, 'bio', l.bio, 'focusAreas', to_jsonb(l.focus_areas), 'languages', to_jsonb(l.languages),
    'formats', to_jsonb(l.formats), 'locationText', l.location_text, 'openSlots', l.open_slots,
    'photoPath', l.photo_path, 'videoPath', l.video_path, 'priceFrom', l.price_from) || private.review_summary(o.id)
  from public.coach_listings l join public.organizations o on o.id = l.organization_id
  where l.organization_id = p_org;
$$;
revoke all on function private.listing_json(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- Hilfen
-- ---------------------------------------------------------------------
-- Kunden-ID im persönlichen Bereich (Selbst-Tracker) eines Nutzers
create or replace function private.personal_client_of(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c
  join public.organizations o on o.id = c.organization_id and o.kind = 'personal' and o.status = 'active' and o.created_by = p_user
  where c.user_id = p_user and c.status not in ('archived', 'cancelled', 'prospect')
  limit 1;
$$;

-- Kurzname „Vorname N.“ (Anzeigename hat Vorrang)
create or replace function private.short_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(p.display_name), ''),
    nullif(split_part(btrim(p.full_name), ' ', 1)
      || case when split_part(btrim(p.full_name), ' ', 2) <> '' then ' ' || left(split_part(btrim(p.full_name), ' ', 2), 1) || '.' else '' end, ''), '?')
  from public.profiles p where p.id = p_user;
$$;
revoke all on function private.personal_client_of(uuid), private.short_name(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) Trainingspartner (nur Selbst-Tracker, höchstens 3 Partner)
-- ---------------------------------------------------------------------
create table public.partner_invites (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);
alter table public.partner_invites enable row level security;
create policy partner_invites_select on public.partner_invites for select to authenticated using (user_id = (select auth.uid()));

create table public.training_partners (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index training_partners_b_idx on public.training_partners (user_b);
alter table public.training_partners enable row level security;
create policy training_partners_select on public.training_partners for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy training_partners_delete on public.training_partners for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));
grant select, delete on public.training_partners to authenticated;
grant select on public.partner_invites to authenticated;

create or replace function private.partner_new_code()
returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1), '')
  from generate_series(1, 8);
$$;
revoke all on function private.partner_new_code() from public, anon, authenticated;

-- Eigenen Einladungscode holen (p_new = neuen Code erzeugen, alter wird ungültig)
create or replace function public.partner_my_code(p_new boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_code text;
begin
  if v_me is null or private.personal_client_of(v_me) is null then raise exception 'personal_only' using errcode = '42501'; end if;
  select code into v_code from public.partner_invites where user_id = v_me;
  if v_code is null or p_new then
    for i in 1..5 loop
      begin
        v_code := private.partner_new_code();
        insert into public.partner_invites (user_id, code) values (v_me, v_code)
          on conflict (user_id) do update set code = excluded.code, created_at = now();
        return v_code;
      exception when unique_violation then null;
      end;
    end loop;
    raise exception 'code_failed' using errcode = '55000';
  end if;
  return v_code;
end $$;

-- Code eines anderen Selbst-Trackers einlösen; der Code ist danach verbraucht
create or replace function public.partner_accept(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_other uuid;
begin
  if v_me is null or private.personal_client_of(v_me) is null then raise exception 'personal_only' using errcode = '42501'; end if;
  select user_id into v_other from public.partner_invites where code = upper(btrim(coalesce(p_code, ''))) for update;
  if v_other is null or private.personal_client_of(v_other) is null then raise exception 'invalid_code' using errcode = '22023'; end if;
  if v_other = v_me then raise exception 'own_code' using errcode = '22023'; end if;
  if exists (select 1 from public.training_partners where user_a = least(v_me, v_other) and user_b = greatest(v_me, v_other)) then
    raise exception 'already_partners' using errcode = '22023';
  end if;
  if (select count(*) from public.training_partners where v_me in (user_a, user_b)) >= 3
     or (select count(*) from public.training_partners where v_other in (user_a, user_b)) >= 3 then
    raise exception 'partner_limit' using errcode = '54000';
  end if;
  insert into public.training_partners (user_a, user_b) values (least(v_me, v_other), greatest(v_me, v_other));
  delete from public.partner_invites where user_id = v_other;
  perform private.notify(v_other, (select c.organization_id from public.clients c where c.id = private.personal_client_of(v_other)),
    'training', 'partner.joined', '{}'::jsonb, '/kunde/trainingspartner', 'partner_joined:' || v_me);
  return v_other;
end $$;

-- Übersicht der Partner: Kurzname, Einheiten der letzten 7 Tage, letzte Einheit, laufende Einheit mit den letzten Sätzen
create or replace function public.partner_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null or private.personal_client_of(v_me) is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', p.uid, 'name', private.short_name(p.uid), 'since', p.created_at,
      'weekSessions', (select count(*) from public.workout_sessions s where s.client_id = p.cid and s.status = 'completed'
                         and s.finished_at > now() - interval '7 days'),
      'lastSession', (select jsonb_build_object('title', s.title, 'finishedAt', s.finished_at) from public.workout_sessions s
                         where s.client_id = p.cid and s.status = 'completed' order by s.finished_at desc nulls last limit 1),
      'live', (select jsonb_build_object('title', s.title, 'startedAt', s.started_at, 'status', s.status,
                 'doneSets', (select count(*) from public.workout_sets w where w.session_id = s.id and w.completed),
                 'sets', coalesce((select jsonb_agg(jsonb_build_object('exercise', w.exercise_name, 'set', w.set_index + 1,
                     'weight', w.weight_kg, 'reps', w.reps, 'seconds', w.duration_seconds, 'at', w.completed_at) order by w.completed_at desc)
                   from (select * from public.workout_sets w0 where w0.session_id = s.id and w0.completed
                         order by w0.completed_at desc nulls last limit 8) w), '[]'::jsonb))
               from public.workout_sessions s where s.client_id = p.cid and s.status in ('in_progress', 'paused')
                 and s.started_at > now() - interval '4 hours' order by s.started_at desc limit 1)
    ) order by p.created_at)
    from (select case when t.user_a = v_me then t.user_b else t.user_a end as uid, t.created_at,
                 private.personal_client_of(case when t.user_a = v_me then t.user_b else t.user_a end) as cid
          from public.training_partners t where v_me in (t.user_a, t.user_b)) p
    where p.cid is not null), '[]'::jsonb);
end $$;

-- Anfeuern: eine Benachrichtigung je Partner und 10 Minuten
create or replace function public.partner_cheer(p_partner uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_cid uuid;
begin
  if v_me is null or not exists (select 1 from public.training_partners where user_a = least(v_me, p_partner) and user_b = greatest(v_me, p_partner)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_cid := private.personal_client_of(p_partner);
  if v_cid is null then return false; end if;
  perform private.notify(p_partner, (select organization_id from public.clients where id = v_cid), 'training', 'partner.cheer', '{}'::jsonb,
    '/kunde/trainingspartner', 'partner_cheer:' || v_me || ':' || floor(extract(epoch from now()) / 600)::bigint);
  return true;
end $$;

revoke all on function public.partner_my_code(boolean), public.partner_accept(text), public.partner_overview(), public.partner_cheer(uuid) from public, anon;
grant execute on function public.partner_my_code(boolean), public.partner_accept(text), public.partner_overview(), public.partner_cheer(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) Wochen-Liga: 5 Stufen, Gruppen bis 30, montags Auf- und Abstieg
--    Kunden eines Coaches spielen unter sich (pool_org = Coach-Organisation), Selbst-Tracker in einer offenen Liga (pool_org null).
-- ---------------------------------------------------------------------
create table public.league_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  pool_org uuid references public.organizations (id) on delete cascade,
  tier smallint not null default 1 check (tier between 1 and 5),
  group_no int not null default 0 check (group_no >= 0),
  nickname text not null check (char_length(btrim(nickname)) between 2 and 24 and nickname !~ '[<>]'),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index league_members_nick_idx on public.league_members (coalesce(pool_org, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(nickname)));
create index league_members_group_idx on public.league_members (pool_org, tier, group_no);
create index league_members_client_idx on public.league_members (client_id);
create trigger league_members_touch before update on public.league_members for each row execute function private.touch_updated_at();
alter table public.league_members enable row level security;
create policy league_members_select on public.league_members for select to authenticated using (user_id = (select auth.uid()));
grant select on public.league_members to authenticated;

create table public.league_results (
  week_start date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  tier smallint not null check (tier between 1 and 5),
  points int not null check (points >= 0),
  rank int not null check (rank >= 1),
  group_size int not null check (group_size >= 1),
  outcome text not null check (outcome in ('up', 'stay', 'down')),
  primary key (week_start, user_id)
);
create index league_results_user_idx on public.league_results (user_id, week_start desc);
alter table public.league_results enable row level security;
create policy league_results_select on public.league_results for select to authenticated using (user_id = (select auth.uid()));
grant select on public.league_results to authenticated;

create table public.league_weeks (
  week_start date primary key,
  processed_at timestamptz not null default now()
);
alter table public.league_weeks enable row level security;  -- nur Systemjob

-- Punkte einer Woche: Training 20 (max. 2 je Tag), Aktivität 10 (max. 2 je Tag), Ernährungstag 5, Gewohnheit 2 (max. 35), Check-in 15
create or replace function private.league_points(p_client uuid, p_from date, p_to date)
returns int language sql stable security definer set search_path = '' as $$
  select (
    coalesce((select sum(least(x.n, 2)) * 20 from (select count(*) as n from public.workout_sessions s
      where s.client_id = p_client and s.status = 'completed' and (s.finished_at at time zone 'Europe/Berlin')::date between p_from and p_to
      group by (s.finished_at at time zone 'Europe/Berlin')::date) x), 0)
  + coalesce((select sum(least(y.n, 2)) * 10 from (select count(*) as n from public.activities a
      where a.client_id = p_client and a.status = 'completed' and a.performed_on between p_from and p_to group by a.performed_on) y), 0)
  + coalesce((select count(distinct n.log_date) * 5 from public.nutrition_logs n where n.client_id = p_client and n.log_date between p_from and p_to), 0)
  + coalesce((select least(count(*), 35) * 2 from public.habit_logs h where h.client_id = p_client and (h.value is null or h.value > 0)
      and h.log_date between p_from and p_to), 0)
  + coalesce((select count(*) * 15 from public.checkins k where k.client_id = p_client and k.submitted_at is not null
      and k.due_date between p_from and p_to), 0)
  )::int;
$$;

create or replace function private.league_week_start()
returns date language sql stable set search_path = '' as $$
  select date_trunc('week', (now() at time zone 'Europe/Berlin'))::date;
$$;

-- Freie Gruppe in Stufe/Pool (unter 30 Mitglieder), sonst neue
create or replace function private.league_free_group(p_pool uuid, p_tier smallint)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select g.group_no from (select m.group_no, count(*) as n from public.league_members m
       where m.pool_org is not distinct from p_pool and m.tier = p_tier group by m.group_no) g where g.n < 30 order by g.group_no limit 1),
    (select coalesce(max(m.group_no) + 1, 0) from public.league_members m where m.pool_org is not distinct from p_pool and m.tier = p_tier));
$$;
revoke all on function private.league_points(uuid, date, date), private.league_week_start(), private.league_free_group(uuid, smallint) from public, anon, authenticated;

-- Beitreten oder Spitznamen ändern (aus dem aktuellen Bereich: Coach-Organisation oder persönlicher Bereich)
create or replace function public.league_join(p_org uuid, p_nickname text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_client uuid; v_kind text; v_pool uuid; v_nick text := btrim(coalesce(p_nickname, '')); v_cur public.league_members;
begin
  v_client := private.my_client_id(p_org);
  if v_me is null or v_client is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_nick) not between 2 and 24 or v_nick ~ '[<>]' then raise exception 'nickname_invalid' using errcode = '22023'; end if;
  select kind into v_kind from public.organizations where id = p_org;
  v_pool := case when v_kind = 'personal' then null else p_org end;
  select * into v_cur from public.league_members where user_id = v_me for update;
  begin
    if v_cur.user_id is null then
      insert into public.league_members (user_id, client_id, organization_id, pool_org, tier, group_no, nickname)
      values (v_me, v_client, p_org, v_pool, 1, private.league_free_group(v_pool, 1::smallint), v_nick);
    elsif v_cur.pool_org is not distinct from v_pool then
      update public.league_members set nickname = v_nick, client_id = v_client, organization_id = p_org where user_id = v_me;
    else
      update public.league_members set nickname = v_nick, client_id = v_client, organization_id = p_org, pool_org = v_pool,
        tier = 1, group_no = private.league_free_group(v_pool, 1::smallint), joined_at = now() where user_id = v_me;
    end if;
  exception when unique_violation then
    raise exception 'nickname_taken' using errcode = '23505';
  end;
end $$;

create or replace function public.league_leave()
returns void language sql security definer set search_path = '' as $$
  delete from public.league_members where user_id = (select auth.uid());
$$;

-- Tabelle der eigenen Gruppe (diese Woche), mit Auf-/Abstiegszonen und letztem Ergebnis
create or replace function public.league_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m public.league_members; v_week date := private.league_week_start(); v_rows jsonb; v_last jsonb;
begin
  select jsonb_build_object('weekStart', r.week_start, 'tier', r.tier, 'points', r.points, 'rank', r.rank, 'size', r.group_size, 'outcome', r.outcome)
    into v_last from public.league_results r where r.user_id = v_me order by r.week_start desc limit 1;
  select * into m from public.league_members where user_id = v_me;
  if m.user_id is null then return jsonb_build_object('joined', false, 'last', v_last); end if;
  with g as (
    select x.user_id, x.nickname, x.joined_at, private.league_points(x.client_id, v_week, v_week + 6) as pts
    from public.league_members x where x.pool_org is not distinct from m.pool_org and x.tier = m.tier and x.group_no = m.group_no
  ), r as (
    select g.*, row_number() over (order by g.pts desc, g.joined_at) as rk, count(*) over () as total from g
  )
  select jsonb_agg(jsonb_build_object('rank', r.rk, 'nickname', r.nickname, 'points', r.pts, 'me', r.user_id = v_me) order by r.rk)
    into v_rows from r;
  return jsonb_build_object('joined', true, 'nickname', m.nickname, 'tier', m.tier, 'coachPool', m.pool_org is not null,
    'weekStart', v_week, 'rows', coalesce(v_rows, '[]'::jsonb), 'last', v_last,
    'myPoints', private.league_points(m.client_id, v_week, v_week + 6));
end $$;

-- Systemjob (montags): Vorwoche werten, Stufen anpassen, Gruppen neu mischen, Benachrichtigungen
create or replace function public.process_leagues()
returns int language plpgsql security definer set search_path = '' as $$
declare v_prev date := private.league_week_start() - 7; v_n int;
begin
  insert into public.league_weeks (week_start) values (v_prev) on conflict do nothing;
  if not found then return 0; end if;
  insert into public.league_results (week_start, user_id, tier, points, rank, group_size, outcome)
  select v_prev, x.user_id, x.tier, x.pts, x.rk, x.total,
    case when x.tier < 5 and x.pts > 0 and x.rk <= 3 then 'up'
         when x.tier > 1 and (x.pts = 0 or (x.total >= 6 and x.rk > x.total - 3)) then 'down'
         else 'stay' end
  from (
    select p.*, row_number() over (partition by p.pool_org, p.tier, p.group_no order by p.pts desc, p.joined_at) as rk,
           count(*) over (partition by p.pool_org, p.tier, p.group_no) as total
    from (select lm.user_id, lm.pool_org, lm.tier, lm.group_no, lm.joined_at, private.league_points(lm.client_id, v_prev, v_prev + 6) as pts
          from public.league_members lm where lm.joined_at < ((v_prev + 7)::timestamp at time zone 'Europe/Berlin')) p
  ) x;
  get diagnostics v_n = row_count;
  update public.league_members m set tier = m.tier + case r.outcome when 'up' then 1 when 'down' then -1 else 0 end
    from public.league_results r where r.week_start = v_prev and r.user_id = m.user_id and r.outcome <> 'stay';
  update public.league_members m set group_no = g.gn
    from (select user_id, ((row_number() over (partition by pool_org, tier order by random())) - 1)::int / 30 as gn from public.league_members) g
    where g.user_id = m.user_id;
  insert into public.notifications (user_id, organization_id, category, type_key, params, link, dedupe_key)
  select r.user_id, m.organization_id, 'training', 'league.' || r.outcome, jsonb_build_object('rank', r.rank), '/kunde/liga', 'league:' || v_prev
  from public.league_results r join public.league_members m on m.user_id = r.user_id
  where r.week_start = v_prev
  on conflict (user_id, dedupe_key) do nothing;
  return v_n;
end $$;

revoke all on function public.league_join(uuid, text), public.league_leave(), public.league_board() from public, anon;
grant execute on function public.league_join(uuid, text), public.league_leave(), public.league_board() to authenticated;
revoke all on function public.process_leagues() from public, anon, authenticated;
grant execute on function public.process_leagues() to service_role;
