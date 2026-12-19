-- Runde 4, Paket S4 (Alle): angemeldete Geräte verwalten, Hinweis-Mail bei neuem Gerät,
-- Fortschritt per Link mit Familie teilen (nur lesen, widerrufbar).

-- ---------------------------------------------------------------------------
-- 1) Angemeldete Geräte
-- Eine Zeile je Supabase-Sitzung (session_id aus dem JWT). Erfasst im Proxy höchstens alle 15 Minuten
-- je Browser. Gespeichert wird nur eine grobe Beschreibung (Browser, System, Geräteart) – keine IP-Adresse.
create table public.user_devices (
  session_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  browser text not null default '' check (char_length(browser) <= 40),
  os text not null default '' check (char_length(os) <= 40),
  kind text not null default 'desktop' check (kind in ('desktop', 'mobile', 'tablet', 'app')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  -- Hinweis-Mail: none = keine nötig, pending = Job verschickt sie, sent = verschickt
  alert_state text not null default 'none' check (alert_state in ('none', 'pending', 'sent'))
);
create index user_devices_user_idx on public.user_devices (user_id, last_seen desc);
create index user_devices_alert_idx on public.user_devices (alert_state) where alert_state = 'pending';
alter table public.user_devices enable row level security;
revoke all on public.user_devices from anon, authenticated;
grant select on public.user_devices to authenticated;
create policy user_devices_select on public.user_devices for select to authenticated using (user_id = (select auth.uid()));

-- Aufruf aus dem Proxy mit dem Token der Person. Gibt false zurück, wenn die Sitzung nicht mehr besteht
-- (z. B. auf einem anderen Gerät abgemeldet) – der Proxy meldet den Browser dann ab.
create or replace function public.touch_device(p_browser text, p_os text, p_kind text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_sid uuid;
  v_created timestamptz;
  v_inserted boolean;
begin
  if v_uid is null then return false; end if;
  begin
    v_sid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then return true;
  end;
  if v_sid is null then return true; end if; -- ältere Tokens ohne Sitzungs-ID: nichts erfassen
  select s.created_at into v_created from auth.sessions s where s.id = v_sid and s.user_id = v_uid;
  if not found then
    delete from public.user_devices where session_id = v_sid;
    return false;
  end if;
  insert into public.user_devices as d (session_id, user_id, browser, os, kind)
  values (v_sid, v_uid, left(coalesce(p_browser, ''), 40), left(coalesce(p_os, ''), 40),
    case when p_kind in ('desktop', 'mobile', 'tablet', 'app') then p_kind else 'desktop' end)
  on conflict (session_id) do update set last_seen = now(), browser = excluded.browser, os = excluded.os, kind = excluded.kind
    where d.user_id = v_uid
  returning (xmax = 0) into v_inserted;
  -- Hinweis-Mail nur bei einer frischen Anmeldung (Sitzung jünger als 1 Stunde) und wenn es schon ein anderes Gerät gab.
  -- Beim ersten Gerät überhaupt und für Sitzungen, die vor dieser Funktion bestanden, wird nichts verschickt.
  if coalesce(v_inserted, false) and v_created > now() - interval '1 hour'
     and exists (select 1 from public.user_devices o where o.user_id = v_uid and o.session_id <> v_sid) then
    update public.user_devices set alert_state = 'pending' where session_id = v_sid;
  end if;
  -- Aufräumen: Geräte, deren Sitzung es nicht mehr gibt
  delete from public.user_devices d where d.user_id = v_uid
    and not exists (select 1 from auth.sessions s where s.id = d.session_id);
  return true;
end $$;
revoke all on function public.touch_device(text, text, text) from public, anon;
grant execute on function public.touch_device(text, text, text) to authenticated;

-- Eigene Geräte mit Markierung des aktuellen
create or replace function public.my_devices()
returns table (session_id uuid, browser text, os text, kind text, first_seen timestamptz, last_seen timestamptz, current boolean)
language sql stable security definer set search_path = '' as $$
  select d.session_id, d.browser, d.os, d.kind, d.first_seen, d.last_seen,
    d.session_id::text = coalesce((select auth.jwt()) ->> 'session_id', '')
  from public.user_devices d
  where d.user_id = (select auth.uid())
    and exists (select 1 from auth.sessions s where s.id = d.session_id)
  order by d.last_seen desc
  limit 50;
$$;
revoke all on function public.my_devices() from public, anon;
grant execute on function public.my_devices() to authenticated;

-- Ein Gerät abmelden (nicht das aktuelle; dafür gibt es „Abmelden“). Löscht die Sitzung und damit ihre Refresh-Tokens.
create or replace function public.revoke_device(p_session uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_session::text = coalesce((select auth.jwt()) ->> 'session_id', '') then raise exception 'current_session' using errcode = '22023'; end if;
  delete from auth.sessions where id = p_session and user_id = v_uid;
  delete from public.user_devices where session_id = p_session and user_id = v_uid;
  return found;
end $$;
revoke all on function public.revoke_device(uuid) from public, anon;
grant execute on function public.revoke_device(uuid) to authenticated;

-- Alle anderen Geräte abmelden
create or replace function public.revoke_other_devices()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_sid text := coalesce((select auth.jwt()) ->> 'session_id', ''); v_n int;
begin
  if v_uid is null or v_sid = '' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from auth.sessions where user_id = v_uid and id::text <> v_sid;
  get diagnostics v_n = row_count;
  delete from public.user_devices where user_id = v_uid and session_id::text <> v_sid;
  return v_n;
end $$;
revoke all on function public.revoke_other_devices() from public, anon;
grant execute on function public.revoke_other_devices() to authenticated;

-- Job: offene Hinweis-Mails holen und als erledigt markieren (Versand im Job über email_outbox)
create or replace function public.claim_device_alerts(p_limit int default 50)
returns table (session_id uuid, user_id uuid, browser text, os text, kind text, first_seen timestamptz)
language sql volatile security definer set search_path = '' as $$
  update public.user_devices d set alert_state = 'sent'
  where d.session_id in (
    select x.session_id from public.user_devices x where x.alert_state = 'pending'
    order by x.first_seen limit greatest(1, least(p_limit, 200)) for update skip locked)
  returning d.session_id, d.user_id, d.browser, d.os, d.kind, d.first_seen;
$$;
revoke all on function public.claim_device_alerts(int) from public, anon, authenticated;
grant execute on function public.claim_device_alerts(int) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Fortschritt mit Familie teilen
-- Nur der Hash des Links wird gespeichert. Gezeigt werden nur ausgewählte Kennzahlen,
-- Gewicht nur als Veränderung, keine Fotos, Laborwerte, Zyklus- oder Körperfettdaten.
create table public.progress_share_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  display_name text not null default '' check (char_length(display_name) <= 40),
  show_weight boolean not null default false,
  show_workouts boolean not null default true,
  show_streak boolean not null default true,
  show_activities boolean not null default false,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_viewed_at timestamptz,
  view_count int not null default 0,
  created_at timestamptz not null default now()
);
create index progress_share_links_client_idx on public.progress_share_links (client_id, created_at desc);
alter table public.progress_share_links enable row level security;
revoke all on public.progress_share_links from anon, authenticated;
grant select on public.progress_share_links to authenticated;
-- Nur die Person selbst sieht ihre Links (auch der Coach nicht: privat zwischen Kunde und Familie)
create policy progress_share_links_select on public.progress_share_links for select to authenticated
  using (created_by = (select auth.uid()) and private.is_own_client(client_id));

create or replace function public.create_progress_share(
  p_client uuid, p_token_hash text, p_label text, p_display_name text,
  p_weight boolean, p_workouts boolean, p_streak boolean, p_activities boolean, p_days int)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid();
begin
  if not private.is_own_client(p_client) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not (coalesce(p_weight, false) or coalesce(p_workouts, false) or coalesce(p_streak, false) or coalesce(p_activities, false)) then
    raise exception 'nothing_selected' using errcode = '22023';
  end if;
  if p_days is not null and p_days not in (7, 30, 90, 365) then raise exception 'invalid_days' using errcode = '22023'; end if;
  if (select count(*) from public.progress_share_links l where l.client_id = p_client and l.revoked_at is null
      and (l.expires_at is null or l.expires_at > now())) >= 5 then
    raise exception 'limit_reached' using errcode = '22023';
  end if;
  select c.organization_id into v_org from public.clients c where c.id = p_client;
  insert into public.progress_share_links (id, organization_id, client_id, created_by, token_hash, label, display_name,
    show_weight, show_workouts, show_streak, show_activities, expires_at)
  values (v_id, v_org, p_client, (select auth.uid()), p_token_hash, btrim(p_label), btrim(coalesce(p_display_name, '')),
    coalesce(p_weight, false), coalesce(p_workouts, false), coalesce(p_streak, false), coalesce(p_activities, false),
    case when p_days is null then null else now() + make_interval(days => p_days) end);
  return v_id;
end $$;
revoke all on function public.create_progress_share(uuid, text, text, text, boolean, boolean, boolean, boolean, int) from public, anon;
grant execute on function public.create_progress_share(uuid, text, text, text, boolean, boolean, boolean, boolean, int) to authenticated;

create or replace function public.revoke_progress_share(p_id uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.progress_share_links l set revoked_at = now()
  where l.id = p_id and l.revoked_at is null and l.created_by = (select auth.uid()) and private.is_own_client(l.client_id);
  return found;
end $$;
revoke all on function public.revoke_progress_share(uuid) from public, anon;
grant execute on function public.revoke_progress_share(uuid) to authenticated;

-- Öffentliche Ansicht über den Link (anon). Liefert nur die freigegebenen Kennzahlen als Zusammenfassung.
create or replace function public.public_progress_share(p_token text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  l public.progress_share_links;
  v_tz text;
  v_today date;
  v_from date;
  v_weeks jsonb;
  v_streak int := 0;
  v_w date;
  v_weight numeric;
  v_hide boolean;
  v_unit text;
  v_activities int;
  v_last date;
begin
  if p_token is null or char_length(p_token) not between 20 and 100 then return null; end if;
  select * into l from public.progress_share_links x
  where x.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then return null; end if;
  if l.revoked_at is not null or (l.expires_at is not null and l.expires_at <= now()) then
    return jsonb_build_object('state', 'expired');
  end if;
  -- Konto/Organisation nicht mehr aktiv: Link wirkt nicht mehr
  if not exists (select 1 from public.clients c join public.organizations o on o.id = c.organization_id and o.status = 'active'
                 where c.id = l.client_id and c.user_id = l.created_by) then
    return jsonb_build_object('state', 'expired');
  end if;
  update public.progress_share_links set last_viewed_at = now(), view_count = view_count + 1 where id = l.id;

  select coalesce(o.timezone, 'Europe/Berlin') into v_tz from public.organizations o where o.id = l.organization_id;
  v_today := (now() at time zone v_tz)::date;
  v_from := date_trunc('week', v_today)::date - 7 * 11; -- 12 Wochen inkl. der laufenden

  -- Trainings je Woche (Montag als Wochenbeginn)
  select coalesce(jsonb_agg(jsonb_build_object('week', w.wk, 'count', coalesce(c.n, 0)) order by w.wk), '[]'::jsonb) into v_weeks
  from (select generate_series(v_from, date_trunc('week', v_today)::date, interval '7 days')::date as wk) w
  left join (
    select date_trunc('week', (s.finished_at at time zone v_tz))::date as wk, count(*)::int as n
    from public.workout_sessions s
    where s.client_id = l.client_id and s.status = 'completed' and s.finished_at >= (v_from::timestamp at time zone v_tz)
    group by 1) c on c.wk = w.wk;

  -- Wochenserie (bis 52 Wochen): laufende Woche zählt mit, wenn schon trainiert, sonst ab Vorwoche
  v_w := date_trunc('week', v_today)::date;
  if not exists (select 1 from public.workout_sessions s where s.client_id = l.client_id and s.status = 'completed'
                 and date_trunc('week', (s.finished_at at time zone v_tz))::date = v_w) then
    v_w := v_w - 7;
  end if;
  while v_streak < 52 and exists (select 1 from public.workout_sessions s where s.client_id = l.client_id and s.status = 'completed'
        and s.finished_at >= (v_w::timestamp at time zone v_tz) and s.finished_at < ((v_w + 7)::timestamp at time zone v_tz)) loop
    v_streak := v_streak + 1;
    v_w := v_w - 7;
  end loop;

  select max((s.finished_at at time zone v_tz)::date) into v_last from public.workout_sessions s
  where s.client_id = l.client_id and s.status = 'completed';

  -- Gewicht: nur Veränderung über 12 Wochen, nur wenn freigegeben und nicht ausgeblendet
  if l.show_weight then
    select coalesce(n.hide_body_weight, false) into v_hide from public.client_nutrition_settings n where n.client_id = l.client_id;
    if not coalesce(v_hide, false) then
      select (select m.value from public.body_measurements m where m.client_id = l.client_id and m.metric_key = 'weight'
                and m.measured_on <= v_today order by m.measured_on desc limit 1)
           - (select m.value from public.body_measurements m where m.client_id = l.client_id and m.metric_key = 'weight'
                and m.measured_on <= v_today and m.measured_on >= v_from order by m.measured_on asc limit 1)
        into v_weight;
    end if;
  end if;
  select coalesce(p.unit_system, 'metric') into v_unit from public.profiles p where p.id = l.created_by;

  if l.show_activities then
    select count(*)::int into v_activities from public.activities a
    where a.client_id = l.client_id and a.status = 'completed' and a.performed_on between v_from and v_today;
  end if;

  return jsonb_build_object(
    'state', 'ok',
    'name', nullif(l.display_name, ''),
    'expiresAt', l.expires_at,
    'unit', v_unit,
    'from', v_from,
    'weeks', case when l.show_workouts then v_weeks end,
    'workouts', case when l.show_workouts then (select coalesce(sum((e ->> 'count')::int), 0) from jsonb_array_elements(v_weeks) e) end,
    'lastWorkout', case when l.show_workouts or l.show_streak then v_last end,
    'streak', case when l.show_streak then v_streak end,
    'weightChange', case when l.show_weight then round(v_weight, 1) end,
    'activities', v_activities
  );
end $$;
revoke all on function public.public_progress_share(text) from public;
grant execute on function public.public_progress_share(text) to anon, authenticated;
