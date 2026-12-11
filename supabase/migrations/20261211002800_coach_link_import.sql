-- Coach-Marktplatz, Stufe 5: Übernahme durch den Coach, Datenimport mit Einwilligung je Bereich, Pause des Nutzer-Abos.
-- * Nach beidseitiger Zustimmung gibt der Coach die Kennung des Nutzers ein (A1-XXXX-XXXX, aus dem Gespräch) → Kundenakte beim Coach.
-- * Der Nutzer wählt danach selbst, welche Bereiche kopiert werden (Messwerte, Training, Ernährung, Gewohnheiten, Cardio, Ziele).
--   Es wird kopiert, nicht verschoben: der persönliche Bereich bleibt unverändert erhalten.
-- * Ein bezahltes Nutzer-Abo wird während des Coachings pausiert (Gutschrift für die Restzeit, Stripe), beim Ende fortgesetzt.
--   Die Stripe-Aufrufe macht der Server (billing_state = pause_pending / resume_pending), nicht die Datenbank.

alter table public.coach_requests drop constraint coach_requests_status_check;
alter table public.coach_requests add constraint coach_requests_status_check
  check (status in ('open', 'proposed', 'scheduled', 'agreed', 'declined', 'withdrawn', 'linked', 'ended'));
alter table public.coach_requests
  add column client_id uuid references public.clients (id) on delete set null,
  add column linked_at timestamptz,
  add column ended_at timestamptz,
  add column import_categories text[] not null default '{}'
    check (import_categories <@ array['measurements', 'workouts', 'nutrition', 'habits', 'activities', 'goals']::text[]),
  add column imported_at timestamptz,
  add column billing_state text not null default 'none'
    check (billing_state in ('none', 'pause_pending', 'paused', 'resume_pending', 'resumed', 'cancel_pending', 'cancelled', 'failed')),
  add column billing_error text check (char_length(billing_error) <= 300),
  add column billing_updated_at timestamptz;

drop index public.coach_requests_one_active;
create unique index coach_requests_one_active on public.coach_requests (requester_id)
  where status in ('open', 'proposed', 'scheduled', 'agreed', 'linked');
create index coach_requests_billing_idx on public.coach_requests (billing_state) where billing_state in ('pause_pending', 'resume_pending', 'cancel_pending');

-- Laufende Anfrage blockiert auch im Status linked weitere Anfragen
create or replace function private.has_active_request(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coach_requests where requester_id = p_user and status in ('open', 'proposed', 'scheduled', 'agreed', 'linked'));
$$;
revoke all on function private.has_active_request(uuid) from public, anon;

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
  if private.has_active_request(v_me) then raise exception 'request_active' using errcode = '23505'; end if;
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

-- Nach Übernahme kann nicht mehr „abgelehnt“ werden, sondern nur das Coaching beendet werden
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
-- Coach: Nutzer per Kennung übernehmen
-- ---------------------------------------------------------------------
create or replace function public.link_coach_request(p_request uuid, p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_req public.coach_requests; v_client uuid := gen_random_uuid(); v_lead record; v_sub record; v_existing uuid;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null or not private.has_permission(v_req.organization_id, 'leads.manage')
     or not private.has_permission(v_req.organization_id, 'clients.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_req.status <> 'agreed' then raise exception 'invalid_state' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = v_req.requester_id and public_code = upper(btrim(coalesce(p_code, '')))) then
    raise exception 'code_mismatch' using errcode = '22023';
  end if;
  select first_name, last_name, email into v_lead from public.leads where id = v_req.lead_id;

  -- Bereits (z. B. früher) Kunde dieses Coaches: Akte reaktivieren statt doppelt anlegen
  select id into v_existing from public.clients where organization_id = v_req.organization_id and user_id = v_req.requester_id;
  if v_existing is not null then
    v_client := v_existing;
    update public.clients set status = 'active', archived_at = null, coaching_start = current_date, coaching_end = null where id = v_client;
  else
    insert into public.clients (id, organization_id, user_id, status, first_name, last_name, email, coaching_start, created_by)
    values (v_client, v_req.organization_id, v_req.requester_id, 'active', coalesce(v_lead.first_name, 'Kunde'), v_lead.last_name, v_lead.email,
            current_date, (select auth.uid()));
  end if;
  insert into public.organization_members (organization_id, user_id, role, status)
  values (v_req.organization_id, v_req.requester_id, 'client', 'active')
  on conflict (organization_id, user_id) do update set status = 'active', role = 'client';

  -- Bezahltes Nutzer-Abo pausieren (Server ruft Stripe auf); Test/ohne Stripe: nichts zu tun
  select s.status, s.stripe_subscription_id into v_sub from public.subscriptions s where s.organization_id = v_req.personal_org_id;
  update public.coach_requests set status = 'linked', client_id = v_client, linked_at = now(),
    billing_state = case when v_sub.stripe_subscription_id is not null and v_sub.status in ('active', 'past_due', 'trialing') then 'pause_pending' else 'none' end,
    billing_updated_at = now()
  where id = p_request returning * into v_req;
  update public.leads set converted_client_id = v_client, status = 'won', status_changed_at = now() where id = v_req.lead_id;
  perform private.notify_request_user(v_req, 'finder_linked');
  return v_client;
end $$;

-- ---------------------------------------------------------------------
-- Nutzer: Daten je Bereich in die Kundenakte beim Coach kopieren (einmalig)
-- ---------------------------------------------------------------------
create or replace function public.import_personal_data(p_request uuid, p_categories text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_req public.coach_requests; v_src uuid; v_org uuid; v_dst uuid; v_cats text[];
  v_counts jsonb := '{}'::jsonb; n int; r record; v_new uuid;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null or v_req.requester_id <> (select auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status <> 'linked' or v_req.client_id is null then raise exception 'invalid_state' using errcode = '22023'; end if;
  if v_req.imported_at is not null then raise exception 'already_imported' using errcode = '22023'; end if;
  v_cats := array(select distinct unnest(coalesce(p_categories, '{}')));
  if not v_cats <@ array['measurements', 'workouts', 'nutrition', 'habits', 'activities', 'goals']::text[] then
    raise exception 'invalid_category' using errcode = '22023';
  end if;
  select id into v_src from public.clients where organization_id = v_req.personal_org_id and user_id = v_req.requester_id;
  v_org := v_req.organization_id; v_dst := v_req.client_id;
  if v_src is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  if 'measurements' = any (v_cats) then
    insert into public.body_measurements (id, organization_id, client_id, metric_key, measured_on, value, source, source_note, created_by)
    select gen_random_uuid(), v_org, v_dst, m.metric_key, m.measured_on, m.value, 'import', left(coalesce(m.source_note, 'Selbst-Tracking'), 80), v_req.requester_id
    from public.body_measurements m where m.client_id = v_src;
    get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('measurements', n);
  end if;

  if 'goals' = any (v_cats) then
    insert into public.goals (organization_id, client_id, metric_key, start_value, target_value, start_date, target_date, note, status, created_by)
    select v_org, v_dst, g.metric_key, g.start_value, g.target_value, g.start_date, g.target_date, g.note, g.status, v_req.requester_id
    from public.goals g where g.client_id = v_src;
    get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('goals', n);
  end if;

  if 'activities' = any (v_cats) then
    insert into public.activities (id, organization_id, client_id, activity_type, custom_type, status, performed_on, duration_min, distance_km, avg_heart_rate, rpe, steps, notes, created_by)
    select gen_random_uuid(), v_org, v_dst, a.activity_type, a.custom_type, a.status, a.performed_on, a.duration_min, a.distance_km, a.avg_heart_rate, a.rpe, a.steps, a.notes, v_req.requester_id
    from public.activities a where a.client_id = v_src and a.status <> 'planned';
    get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('activities', n);
  end if;

  if 'nutrition' = any (v_cats) then
    insert into public.nutrition_logs (id, organization_id, client_id, log_date, slot, food_id, name, amount, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, note)
    select gen_random_uuid(), v_org, v_dst, l.log_date, l.slot,
           case when exists (select 1 from public.foods f where f.id = l.food_id and f.organization_id is null) then l.food_id end,
           l.name, l.amount, l.unit, l.kcal, l.protein_g, l.carbs_g, l.fat_g, l.fiber_g, l.note
    from public.nutrition_logs l where l.client_id = v_src;
    get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('nutrition', n);
    insert into public.water_logs (organization_id, client_id, log_date, ml)
    select v_org, v_dst, w.log_date, w.ml from public.water_logs w where w.client_id = v_src
    on conflict (client_id, log_date) do nothing;
  end if;

  if 'habits' = any (v_cats) then
    n := 0;
    for r in select * from public.habits h where h.client_id = v_src loop
      v_new := gen_random_uuid();
      insert into public.habits (id, organization_id, client_id, title, description, kind, target_value, unit, frequency, weekdays, times_per_week,
                                 start_date, end_date, streaks_enabled, paused_at, archived_at, created_by)
      values (v_new, v_org, v_dst, r.title, r.description, r.kind, r.target_value, r.unit, r.frequency, r.weekdays, r.times_per_week,
              r.start_date, r.end_date, r.streaks_enabled, r.paused_at, r.archived_at, v_req.requester_id);
      insert into public.habit_logs (habit_id, log_date, organization_id, client_id, value, note)
      select v_new, hl.log_date, v_org, v_dst, hl.value, hl.note from public.habit_logs hl where hl.habit_id = r.id;
      n := n + 1;
    end loop;
    v_counts := v_counts || jsonb_build_object('habits', n);
  end if;

  if 'workouts' = any (v_cats) then
    n := 0;
    for r in select * from public.workout_sessions s where s.client_id = v_src and s.status = 'completed' loop
      v_new := gen_random_uuid();
      insert into public.workout_sessions (id, organization_id, client_id, title, status, started_at, finished_at, paused_seconds, perceived_exertion, notes)
      values (v_new, v_org, v_dst, r.title, r.status, r.started_at, r.finished_at, r.paused_seconds, r.perceived_exertion, r.notes);
      insert into public.workout_sets (id, session_id, organization_id, client_id, exercise_id, exercise_name, exercise_order, set_index, set_type,
                                       weight_kg, reps, rpe, rir, duration_seconds, distance_m, completed, completed_at, notes)
      select gen_random_uuid(), v_new, v_org, v_dst,
             case when exists (select 1 from public.exercises e where e.id = ws.exercise_id and e.organization_id is null) then ws.exercise_id end,
             ws.exercise_name, ws.exercise_order, ws.set_index, ws.set_type, ws.weight_kg, ws.reps, ws.rpe, ws.rir, ws.duration_seconds, ws.distance_m,
             ws.completed, ws.completed_at, ws.notes
      from public.workout_sets ws where ws.session_id = r.id;
      n := n + 1;
    end loop;
    v_counts := v_counts || jsonb_build_object('workouts', n);
  end if;

  update public.coach_requests set import_categories = v_cats, imported_at = now() where id = p_request returning * into v_req;
  perform private.notify_request_team(v_req, 'finder_imported');
  return v_counts;
end $$;

-- ---------------------------------------------------------------------
-- Coaching beenden (Nutzer oder Coach-Team): Zugang beim Coach endet, Nutzer-Abo wird fortgesetzt
-- ---------------------------------------------------------------------
create or replace function public.end_coaching(p_request uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_req public.coach_requests; v_user boolean;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_user := v_req.requester_id = (select auth.uid());
  if not v_user and not private.has_permission(v_req.organization_id, 'clients.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_req.status <> 'linked' then raise exception 'invalid_state' using errcode = '22023'; end if;
  update public.organization_members set status = 'removed' where organization_id = v_req.organization_id and user_id = v_req.requester_id and role = 'client';
  update public.clients set status = 'completed', coaching_end = current_date where id = v_req.client_id;
  update public.coach_requests set status = 'ended', ended_at = now(), closed_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), ''),
    billing_state = case billing_state when 'paused' then 'resume_pending' when 'pause_pending' then 'none' else billing_state end,
    billing_updated_at = now()
  where id = p_request returning * into v_req;
  if v_user then perform private.notify_request_team(v_req, 'finder_ended');
  else perform private.notify_request_user(v_req, 'finder_ended'); end if;
end $$;

-- ---------------------------------------------------------------------
-- Nutzer: eigene Anfrage (erweitert um Übernahme, Import und Abo-Pause)
-- ---------------------------------------------------------------------
create or replace function public.my_coach_request()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'status', r.status, 'organizationId', r.organization_id, 'coachName', o.name,
    'photoPath', l.photo_path, 'message', r.message, 'createdAt', r.created_at, 'proposalNote', r.proposal_note,
    'startsAt', a.starts_at, 'endsAt', a.ends_at, 'meetingUrl', case when r.status in ('proposed', 'scheduled', 'agreed') then a.meeting_url end,
    'userAgreedAt', r.user_agreed_at, 'coachAgreedAt', r.coach_agreed_at, 'closedReason', r.closed_reason,
    'linkedAt', r.linked_at, 'endedAt', r.ended_at, 'importedAt', r.imported_at, 'importCategories', to_jsonb(r.import_categories),
    'billingState', r.billing_state)
  from public.coach_requests r
  join public.organizations o on o.id = r.organization_id
  left join public.coach_listings l on l.organization_id = r.organization_id
  left join public.appointments a on a.id = r.appointment_id
  where r.requester_id = (select auth.uid())
  order by (r.status in ('open', 'proposed', 'scheduled', 'agreed', 'linked')) desc, r.created_at desc
  limit 1;
$$;

revoke all on function public.link_coach_request(uuid, text), public.import_personal_data(uuid, text[]), public.end_coaching(uuid, text) from public, anon;
grant execute on function public.link_coach_request(uuid, text), public.import_personal_data(uuid, text[]), public.end_coaching(uuid, text) to authenticated;

-- Nutzer: pausiertes Abo während der Betreuung kündigen (Restguthaben wird anteilig erstattet, Server/Stripe)
create or replace function public.cancel_paused_consumer_subscription()
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.coach_requests
  where requester_id = (select auth.uid()) and billing_state in ('paused', 'pause_pending') order by linked_at desc nulls last limit 1 for update;
  if v_id is null then raise exception 'invalid_state' using errcode = '22023'; end if;
  update public.coach_requests set billing_state = 'cancel_pending', billing_updated_at = now(), billing_error = null where id = v_id;
end $$;
revoke all on function public.cancel_paused_consumer_subscription() from public, anon;
grant execute on function public.cancel_paused_consumer_subscription() to authenticated;
