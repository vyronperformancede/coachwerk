-- Coach-Marktplatz, Stufe 4: Anfrage, Terminvorschlag (Videocall) und Zustimmung beider Seiten (Konzept vom 11.12.2026).
-- Ablauf:
--   open      Nutzer (Premium) fragt einen sichtbaren Coach an → Interessent (Quelle coach_finder) beim Coach
--   proposed  Coach schlägt einen Termin mit eigenem Videolink vor → Termin im Coach-Kalender (reserviert)
--   scheduled Nutzer nimmt den Termin an (Kalendereintrag für den Nutzer als .ics)
--   agreed    Nach dem Gespräch stimmen beide der Zusammenarbeit zu → Übernahme (Stufe 5)
--   declined / withdrawn / cancelled: beendet; ein reservierter Termin wird abgesagt
-- Nutzerdaten an den Coach: nur Name, E-Mail und Nachricht – mit ausdrücklicher Einwilligung. Tracking-Daten erst in Stufe 5.

create table public.coach_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  personal_org_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'proposed', 'scheduled', 'agreed', 'declined', 'withdrawn', 'linked')),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  consent_at timestamptz not null,
  appointment_id uuid references public.appointments (id) on delete set null,
  proposed_by uuid references auth.users (id) on delete set null,
  proposal_note text check (char_length(proposal_note) <= 500),
  user_agreed_at timestamptz,
  coach_agreed_at timestamptz,
  closed_reason text check (char_length(closed_reason) <= 500),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Je Nutzer höchstens eine laufende Anfrage
create unique index coach_requests_one_active on public.coach_requests (requester_id) where status in ('open', 'proposed', 'scheduled', 'agreed');
create index coach_requests_org_idx on public.coach_requests (organization_id, status, created_at desc);
create trigger coach_requests_touch before update on public.coach_requests for each row execute function private.touch_updated_at();

alter table public.coach_requests enable row level security;
-- Lesen: der Nutzer selbst oder das Team des Coaches (Interessenten verwalten). Schreiben nur über die RPCs unten.
create policy coach_requests_select on public.coach_requests for select to authenticated
  using (requester_id = (select auth.uid()) or private.has_permission(organization_id, 'leads.manage'));
grant select on public.coach_requests to authenticated;

-- Benachrichtigung an alle Teammitglieder mit Interessenten-Recht
create or replace function private.notify_request_team(p_req public.coach_requests, p_type text)
returns void language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in select om.user_id, om.role from public.organization_members om
           where om.organization_id = p_req.organization_id and om.status = 'active' and om.role not in ('client', 'prospect') loop
    if m.role = 'owner' or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'leads.manage') then
      perform private.notify(m.user_id, p_req.organization_id, 'client', 'coach.' || p_type, '{}'::jsonb,
                             '/app/anfragen', 'req:' || p_req.id || ':' || p_type || ':' || extract(epoch from now())::bigint);
    end if;
  end loop;
end $$;

create or replace function private.notify_request_user(p_req public.coach_requests, p_type text)
returns void language sql security definer set search_path = '' as $$
  select private.notify(p_req.requester_id, p_req.personal_org_id, 'client', 'client.' || p_type,
    jsonb_build_object('coach', (select name from public.organizations where id = p_req.organization_id)),
    '/kunde/coach-finden/anfrage', 'req:' || p_req.id || ':' || p_type || ':' || extract(epoch from now())::bigint);
$$;

create or replace function private.cancel_request_appointment(p_req public.coach_requests, p_reason text)
returns void language sql security definer set search_path = '' as $$
  update public.appointments set status = 'cancelled', cancel_reason = left(p_reason, 500)
  where id = p_req.appointment_id and status = 'scheduled';
$$;
revoke all on function private.notify_request_team(public.coach_requests, text), private.notify_request_user(public.coach_requests, text),
  private.cancel_request_appointment(public.coach_requests, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Nutzer: Coach anfragen
-- ---------------------------------------------------------------------
create or replace function public.request_coach(p_org uuid, p_message text, p_consent boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_personal uuid := private.my_personal_org();
  v_id uuid := gen_random_uuid();
  v_lead uuid := gen_random_uuid();
  v_name text; v_email text; v_req public.coach_requests;
begin
  if v_personal is null or not private.can_use_coach_finder() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not (private.marketplace_available() and private.listing_visible(p_org)) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not coalesce(p_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_message)), 0) not between 1 and 1000 then raise exception 'invalid_message' using errcode = '22023'; end if;
  if exists (select 1 from public.coach_requests where requester_id = v_me and status in ('open', 'proposed', 'scheduled', 'agreed')) then
    raise exception 'request_active' using errcode = '23505';
  end if;
  if (select count(*) from public.coach_requests where requester_id = v_me and created_at > now() - interval '7 days') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  select coalesce(nullif(btrim(p.full_name), ''), 'Nutzer'), u.email into v_name, v_email
  from auth.users u left join public.profiles p on p.id = u.id where u.id = v_me;
  insert into public.leads (id, organization_id, status, first_name, last_name, email, source, answers, privacy_consent_at)
  values (v_lead, p_org, 'new', left(split_part(v_name, ' ', 1), 80), left(coalesce(substr(v_name, char_length(split_part(v_name, ' ', 1)) + 2), ''), 80),
          lower(v_email), 'coach_finder', jsonb_build_object('message', btrim(p_message)), now());
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (p_org, v_lead, 'system', 'coach_finder_request');
  insert into public.coach_requests (id, organization_id, requester_id, personal_org_id, lead_id, message, consent_at)
  values (v_id, p_org, v_me, v_personal, v_lead, btrim(p_message), now())
  returning * into v_req;
  perform private.notify_request_team(v_req, 'finder_request');
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Coach: Termin vorschlagen (reserviert sofort im eigenen Kalender), Anfrage ablehnen
-- ---------------------------------------------------------------------
create or replace function public.propose_request_slot(p_request uuid, p_starts timestamptz, p_minutes int, p_meeting_url text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_req public.coach_requests; v_app uuid := gen_random_uuid();
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null or not private.has_permission(v_req.organization_id, 'leads.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status not in ('open', 'proposed') then raise exception 'invalid_state' using errcode = '22023'; end if;
  if p_starts < now() + interval '1 hour' or p_starts > now() + interval '60 days' then raise exception 'invalid_time' using errcode = '22023'; end if;
  if p_minutes not between 15 and 90 then raise exception 'invalid_duration' using errcode = '22023'; end if;
  if p_meeting_url is null or p_meeting_url !~ '^https://[^\s<>"]+$' or char_length(p_meeting_url) > 500 then raise exception 'invalid_url' using errcode = '22023'; end if;
  perform private.cancel_request_appointment(v_req, 'new_proposal');
  begin
    insert into public.appointments (id, organization_id, kind, title, description, host_user_id, starts_at, ends_at, location, meeting_url, status, lead_id, created_by)
    values (v_app, v_req.organization_id, 'consultation', 'Kennenlerngespräch (Coach finden)', nullif(left(btrim(coalesce(p_note, '')), 500), ''),
            (select auth.uid()), p_starts, p_starts + make_interval(mins => p_minutes), 'video', p_meeting_url, 'scheduled', v_req.lead_id, (select auth.uid()));
  exception when exclusion_violation then
    raise exception 'slot_taken' using errcode = '23P01';
  end;
  update public.coach_requests set status = 'proposed', appointment_id = v_app, proposed_by = (select auth.uid()),
    proposal_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
  where id = p_request returning * into v_req;
  update public.leads set status = 'contacted', status_changed_at = now() where id = v_req.lead_id and status = 'new';
  perform private.notify_request_user(v_req, 'finder_proposal');
end $$;

create or replace function public.decline_coach_request(p_request uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_req public.coach_requests; v_user boolean;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_user := v_req.requester_id = (select auth.uid());
  if not v_user and not private.has_permission(v_req.organization_id, 'leads.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status not in ('open', 'proposed', 'scheduled', 'agreed') then raise exception 'invalid_state' using errcode = '22023'; end if;
  perform private.cancel_request_appointment(v_req, case when v_user then 'withdrawn' else 'declined' end);
  update public.coach_requests set status = case when v_user then 'withdrawn' else 'declined' end,
    closed_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), ''), closed_at = now()
  where id = p_request returning * into v_req;
  update public.leads set status = 'rejected', status_changed_at = now() where id = v_req.lead_id and status <> 'won';
  if v_user then perform private.notify_request_team(v_req, 'finder_withdrawn');
  else perform private.notify_request_user(v_req, 'finder_declined'); end if;
end $$;

-- ---------------------------------------------------------------------
-- Nutzer: Termin annehmen oder anderen Termin wünschen
-- ---------------------------------------------------------------------
create or replace function public.respond_request_slot(p_request uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_req public.coach_requests;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null or v_req.requester_id <> (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status <> 'proposed' then raise exception 'invalid_state' using errcode = '22023'; end if;
  if p_accept then
    if not exists (select 1 from public.appointments where id = v_req.appointment_id and status = 'scheduled' and starts_at > now()) then
      raise exception 'slot_expired' using errcode = '22023';
    end if;
    update public.coach_requests set status = 'scheduled' where id = p_request returning * into v_req;
    update public.leads set status = 'call_scheduled', status_changed_at = now() where id = v_req.lead_id;
    perform private.notify_request_team(v_req, 'finder_scheduled');
  else
    perform private.cancel_request_appointment(v_req, 'other_time_requested');
    update public.coach_requests set status = 'open', appointment_id = null where id = p_request returning * into v_req;
    perform private.notify_request_team(v_req, 'finder_reschedule');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Beide: Zusammenarbeit zustimmen (frühestens ab Terminbeginn)
-- ---------------------------------------------------------------------
create or replace function public.agree_coach_request(p_request uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_req public.coach_requests; v_user boolean;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_user := v_req.requester_id = (select auth.uid());
  if not v_user and not private.has_permission(v_req.organization_id, 'leads.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status <> 'scheduled' then raise exception 'invalid_state' using errcode = '22023'; end if;
  if not exists (select 1 from public.appointments where id = v_req.appointment_id and starts_at <= now()) then
    raise exception 'too_early' using errcode = '22023';
  end if;
  if v_user then
    update public.coach_requests set user_agreed_at = coalesce(user_agreed_at, now()) where id = p_request returning * into v_req;
  else
    update public.coach_requests set coach_agreed_at = coalesce(coach_agreed_at, now()) where id = p_request returning * into v_req;
  end if;
  if v_req.user_agreed_at is not null and v_req.coach_agreed_at is not null then
    update public.coach_requests set status = 'agreed' where id = p_request returning * into v_req;
    update public.appointments set status = 'completed' where id = v_req.appointment_id and status = 'scheduled';
    update public.leads set status = 'won', status_changed_at = now() where id = v_req.lead_id;
    perform private.notify_request_team(v_req, 'finder_agreed');
    perform private.notify_request_user(v_req, 'finder_agreed');
  elsif v_user then
    perform private.notify_request_team(v_req, 'finder_user_agreed');
  else
    perform private.notify_request_user(v_req, 'finder_coach_agreed');
  end if;
  return v_req.status;
end $$;

-- ---------------------------------------------------------------------
-- Nutzer: eigene Anfrage mit Coach-Namen und Termin
-- ---------------------------------------------------------------------
create or replace function public.my_coach_request()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'status', r.status, 'organizationId', r.organization_id, 'coachName', o.name,
    'photoPath', l.photo_path, 'message', r.message, 'createdAt', r.created_at, 'proposalNote', r.proposal_note,
    'startsAt', a.starts_at, 'endsAt', a.ends_at, 'meetingUrl', case when r.status in ('proposed', 'scheduled', 'agreed') then a.meeting_url end,
    'userAgreedAt', r.user_agreed_at, 'coachAgreedAt', r.coach_agreed_at, 'closedReason', r.closed_reason)
  from public.coach_requests r
  join public.organizations o on o.id = r.organization_id
  left join public.coach_listings l on l.organization_id = r.organization_id
  left join public.appointments a on a.id = r.appointment_id
  where r.requester_id = (select auth.uid())
  order by (r.status in ('open', 'proposed', 'scheduled', 'agreed')) desc, r.created_at desc
  limit 1;
$$;

revoke all on function public.request_coach(uuid, text, boolean), public.propose_request_slot(uuid, timestamptz, int, text, text),
  public.decline_coach_request(uuid, text), public.respond_request_slot(uuid, boolean), public.agree_coach_request(uuid), public.my_coach_request() from public, anon;
grant execute on function public.request_coach(uuid, text, boolean), public.propose_request_slot(uuid, timestamptz, int, text, text),
  public.decline_coach_request(uuid, text), public.respond_request_slot(uuid, boolean), public.agree_coach_request(uuid), public.my_coach_request() to authenticated;
