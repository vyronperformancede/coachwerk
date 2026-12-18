-- Kalender-Abo (ICS-Feed): Termine einseitig in Google, Apple oder Outlook Kalender abonnieren.
-- Kalender-Apps können sich nicht anmelden, deshalb ein geheimer Link pro Person (nur der Hash wird gespeichert).
create table public.calendar_feeds (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.calendar_feeds enable row level security;
create policy calendar_feeds_select on public.calendar_feeds for select to authenticated using (user_id = (select auth.uid()));
grant select on public.calendar_feeds to authenticated;

-- Neuen Link erzeugen (ersetzt den alten); der Klartext wird nur einmal zurückgegeben
create or replace function public.calendar_feed_create()
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  insert into public.calendar_feeds (user_id, token_hash) values ((select auth.uid()), encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
  return v_token;
end $$;
revoke execute on function public.calendar_feed_create() from public, anon;
grant execute on function public.calendar_feed_create() to authenticated;

create or replace function public.calendar_feed_delete()
returns void language sql security definer set search_path = '' as $$
  delete from public.calendar_feeds where user_id = (select auth.uid());
$$;
revoke execute on function public.calendar_feed_delete() from public, anon;
grant execute on function public.calendar_feed_delete() to authenticated;

-- Termine zum Link: eigene Termine als Gastgeber (aktives Team-Mitglied) und eigene Kundentermine.
-- Keine Beschreibung und keine Notizen, nur was ein Kalender braucht.
create or replace function public.calendar_feed_events(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select f.user_id into v_user from public.calendar_feeds f where f.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_user is null then return null; end if;
  update public.calendar_feeds set last_used_at = now() where user_id = v_user and (last_used_at is null or last_used_at < now() - interval '1 hour');
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'startsAt', a.starts_at, 'endsAt', a.ends_at,
      'location', a.location_detail, 'meetingUrl', a.meeting_url, 'status', a.status, 'updatedAt', a.updated_at) order by a.starts_at)
    from (
      select ap.* from public.appointments ap
      where ap.starts_at > now() - interval '30 days' and ap.starts_at < now() + interval '365 days'
        and ap.status in ('scheduled', 'cancelled', 'completed')
        and (
          (ap.host_user_id = v_user and exists (select 1 from public.organization_members m where m.organization_id = ap.organization_id
             and m.user_id = v_user and m.status = 'active' and m.role not in ('client', 'prospect')))
          or exists (select 1 from public.clients c where c.id = ap.client_id and c.user_id = v_user)
        )
      order by ap.starts_at limit 500
    ) a), '[]'::jsonb);
end $$;
revoke execute on function public.calendar_feed_events(text) from public;
grant execute on function public.calendar_feed_events(text) to anon, authenticated;
