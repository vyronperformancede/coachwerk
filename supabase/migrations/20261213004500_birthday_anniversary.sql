-- Kunden binden: Geburtstag und Coaching-Jubiläum als Auslöser, Aktion „Um Erfolgsgeschichte bitten“.
-- Geburtsdatum ist optional (Coach in der Kundenakte oder Kunde selbst in den Einstellungen) und wird nur für
-- Glückwünsche genutzt; es erscheint nicht in Push-Texten oder E-Mail-Betreffs.

alter table public.clients add column birth_date date check (birth_date >= date '1900-01-01');

create or replace function private.clients_check_birth_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date is not null and new.birth_date > current_date then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger clients_check_birth_date before insert or update of birth_date on public.clients
  for each row execute function private.clients_check_birth_date();

-- Kunde trägt seinen Geburtstag selbst ein (oder löscht ihn)
create or replace function public.set_own_birth_date(p_client uuid, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.clients set birth_date = p_date where id = p_client;
end $$;
revoke all on function public.set_own_birth_date(uuid, date) from public, anon;
grant execute on function public.set_own_birth_date(uuid, date) to authenticated;

-- Jahrestag? (29.02. zählt in Nicht-Schaltjahren am 28.02.)
create or replace function private.is_anniversary_day(p_date date, p_day date)
returns boolean language sql immutable set search_path = '' as $$
  select (extract(month from p_date) = extract(month from p_day) and extract(day from p_date) = extract(day from p_day))
    or (extract(month from p_date) = 2 and extract(day from p_date) = 29 and extract(month from p_day) = 2 and extract(day from p_day) = 28
        and extract(day from (make_date(extract(year from p_day)::int, 3, 1) - 1)) = 28);
$$;

create or replace function private.validate_automation()
returns trigger language plpgsql set search_path = '' as $$
declare a jsonb; c jsonb; v_days int; v_hours int; v_real int := 0;
begin
  for a in select * from jsonb_array_elements(new.actions) loop
    if jsonb_typeof(a) <> 'object' or (a ->> 'type') not in ('notify_coach', 'notify_client', 'message_client', 'email_client', 'create_task', 'request_testimonial', 'wait') then
      raise exception 'invalid_action' using errcode = '22023';
    end if;
    if (a ->> 'type') in ('message_client', 'email_client') and (coalesce(char_length(btrim(a ->> 'template')), 0) not between 1 and 2000) then
      raise exception 'invalid_template' using errcode = '22023';
    end if;
    if (a ->> 'type') = 'create_task' and (coalesce(char_length(btrim(a ->> 'title')), 0) not between 1 and 200
        or coalesce((a ->> 'dueDays')::int, 0) not between 0 and 60) then
      raise exception 'invalid_task' using errcode = '22023';
    end if;
    if (a ->> 'type') = 'wait' and coalesce((a ->> 'hours')::int, 0) not between 1 and 1440 then
      raise exception 'invalid_wait' using errcode = '22023';
    end if;
    if a ? 'when' and not private.automation_condition_valid(a -> 'when', new.organization_id) then
      raise exception 'invalid_condition' using errcode = '22023';
    end if;
    if (a ->> 'type') <> 'wait' then v_real := v_real + 1; end if;
  end loop;
  if v_real = 0 then raise exception 'invalid_action' using errcode = '22023'; end if;
  for c in select * from jsonb_array_elements(new.conditions) loop
    if not private.automation_condition_valid(c, new.organization_id) then raise exception 'invalid_condition' using errcode = '22023'; end if;
  end loop;
  v_days := (new.config ->> 'days')::int;
  v_hours := (new.config ->> 'hours')::int;
  if v_days is not null and v_days not between 0 and 365 then raise exception 'invalid_config' using errcode = '22023'; end if;
  if v_hours is not null and v_hours not between 1 and 168 then raise exception 'invalid_config' using errcode = '22023'; end if;
  if tg_op = 'INSERT' and current_user = 'authenticated' then
    if not private.org_has_feature(new.organization_id, 'custom_automations') then
      raise exception 'plan_feature_custom_automations' using errcode = '54000';
    end if;
    new.is_system := false;
    new.created_by := auth.uid();
  end if;
  if tg_op = 'UPDATE' and current_user = 'authenticated' and new.enabled and not old.enabled
     and not private.org_has_feature(new.organization_id, 'automations') then
    raise exception 'plan_feature_automations' using errcode = '54000';
  end if;
  return new;
end $$;

create or replace function private.seed_automations(p_org uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.automation_settings (organization_id) values (p_org) on conflict do nothing;
  if exists (select 1 from public.automations where organization_id = p_org and is_system) then return; end if;
  insert into public.automations (organization_id, trigger, name, enabled, is_system, config, actions) values
    (p_org, 'client_joined', 'Willkommen nach Registrierung', false, true, '{}',
      '[{"type":"message_client","template":"Hallo {vorname}, schön, dass du dabei bist! Dein Coaching-Team von {organisation} meldet sich in Kürze bei dir."}]'),
    (p_org, 'invitation_pending', 'Einladung nicht angenommen', true, true, '{"days":3}', '[{"type":"notify_coach"}]'),
    (p_org, 'checkin_due', 'Check-in fällig: Erinnerung', true, true, '{}', '[{"type":"notify_client"}]'),
    (p_org, 'checkin_overdue', 'Check-in überfällig: Coach informieren', true, true, '{"days":1}', '[{"type":"notify_coach"}]'),
    (p_org, 'plan_assigned', 'Neuer Trainingsplan verfügbar', true, true, '{}', '[{"type":"notify_client"}]'),
    (p_org, 'plan_starts', 'Trainingsplan beginnt', false, true, '{}', '[{"type":"notify_client"}]'),
    (p_org, 'contract_ending', 'Vertrag läuft aus', true, true, '{"days":14}', '[{"type":"notify_coach"}]'),
    (p_org, 'appointment_upcoming', 'Termin-Erinnerung', true, true, '{"hours":24}', '[{"type":"notify_client"}]'),
    (p_org, 'payment_failed', 'Zahlung fehlgeschlagen', true, true, '{}', '[{"type":"notify_coach"}]'),
    (p_org, 'coaching_completed', 'Coaching abgeschlossen: Feedback', false, true, '{}',
      '[{"type":"message_client","template":"Hallo {vorname}, dein Coaching ist abgeschlossen. Wir freuen uns über dein Feedback – antworte einfach auf diese Nachricht."}]'),
    (p_org, 'client_inactive', 'Kunde länger inaktiv', true, true, '{"days":7}', '[{"type":"notify_coach"}]'),
    (p_org, 'client_birthday', 'Geburtstagsgruß', false, true, '{}', '[{"type":"message_client","template":"Alles Gute zum Geburtstag, {vorname}! Wir wünschen dir ein starkes neues Lebensjahr – dein Team von {organisation}."}]'),
    (p_org, 'coaching_anniversary', 'Coaching-Jubiläum', false, true, '{}',
      '[{"type":"message_client","template":"Hallo {vorname}, heute vor {jahre} Jahr(en) haben wir gemeinsam gestartet. Danke für dein Vertrauen – auf das nächste Jahr! Dein Team von {organisation}."},{"type":"request_testimonial"}]');
end $$;

-- Neue Vorlagen für bestehende Organisationen (standardmäßig aus)
insert into public.automations (organization_id, trigger, name, enabled, is_system, config, actions)
select o.id, 'client_birthday', 'Geburtstagsgruß', false, true, '{}', '[{"type":"message_client","template":"Alles Gute zum Geburtstag, {vorname}! Wir wünschen dir ein starkes neues Lebensjahr – dein Team von {organisation}."}]'
from public.organizations o
where exists (select 1 from public.automations a where a.organization_id = o.id and a.is_system)
  and not exists (select 1 from public.automations a where a.organization_id = o.id and a.is_system and a.trigger = 'client_birthday');
insert into public.automations (organization_id, trigger, name, enabled, is_system, config, actions)
select o.id, 'coaching_anniversary', 'Coaching-Jubiläum', false, true, '{}',
  '[{"type":"message_client","template":"Hallo {vorname}, heute vor {jahre} Jahr(en) haben wir gemeinsam gestartet. Danke für dein Vertrauen – auf das nächste Jahr! Dein Team von {organisation}."},{"type":"request_testimonial"}]'
from public.organizations o
where exists (select 1 from public.automations a where a.organization_id = o.id and a.is_system)
  and not exists (select 1 from public.automations a where a.organization_id = o.id and a.is_system and a.trigger = 'coaching_anniversary');

create or replace function public.enqueue_automation_runs()
returns int language plpgsql security definer set search_path = '' as $$
declare v_total int := 0; r record;
begin
  for r in
    select a.id, a.organization_id, a.trigger, a.config, coalesce(o.timezone, 'Europe/Berlin') as tz
    from public.automations a join public.organizations o on o.id = a.organization_id and o.status = 'active'
    where a.enabled and a.trigger in ('invitation_pending', 'checkin_due', 'checkin_overdue', 'plan_starts', 'contract_ending', 'appointment_upcoming', 'client_inactive', 'client_birthday', 'coaching_anniversary')
  loop
    if r.trigger = 'invitation_pending' then
      select v_total + coalesce(sum(private.enqueue_run(i.organization_id, 'invitation_pending', i.client_id, i.id, 'invite:' || i.id, r.id)), 0) into v_total
      from public.invitations i
      where i.organization_id = r.organization_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
        and i.created_at < now() - make_interval(days => coalesce((r.config ->> 'days')::int, 3));
    elsif r.trigger = 'checkin_due' then
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'checkin_due', c.client_id, c.id, 'due:' || c.id, r.id)), 0) into v_total
      from public.checkins c
      where c.organization_id = r.organization_id and c.status = 'open' and c.due_date = (now() at time zone r.tz)::date;
    elsif r.trigger = 'checkin_overdue' then
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'checkin_overdue', c.client_id, c.id, 'overdue:' || c.id, r.id)), 0) into v_total
      from public.checkins c
      where c.organization_id = r.organization_id and c.status = 'open'
        and c.due_date <= (now() at time zone r.tz)::date - coalesce((r.config ->> 'days')::int, 1);
    elsif r.trigger = 'plan_starts' then
      select v_total + coalesce(sum(private.enqueue_run(p.organization_id, 'plan_starts', p.client_id, p.id, 'starts:' || p.id, r.id)), 0) into v_total
      from public.program_assignments p
      where p.organization_id = r.organization_id and p.status in ('scheduled', 'active') and p.start_date = (now() at time zone r.tz)::date;
    elsif r.trigger = 'contract_ending' then
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'contract_ending', c.client_id, c.id,
          'ending:' || c.id || ':' || coalesce(c.cancel_effective_date, c.end_date), r.id)), 0) into v_total
      from public.coaching_contracts c
      where c.organization_id = r.organization_id and c.status in ('active', 'cancelled')
        and coalesce(case when c.status = 'cancelled' then c.cancel_effective_date end, case when not c.auto_renew then c.end_date end)
            between (now() at time zone r.tz)::date and (now() at time zone r.tz)::date + coalesce((r.config ->> 'days')::int, 14);
    elsif r.trigger = 'appointment_upcoming' then
      select v_total + coalesce(sum(private.enqueue_run(a.organization_id, 'appointment_upcoming', a.client_id, a.id, 'appt:' || a.id || ':' || a.starts_at, r.id)), 0) into v_total
      from public.appointments a
      where a.organization_id = r.organization_id and a.status = 'scheduled' and a.client_id is not null
        and a.starts_at between now() and now() + make_interval(hours => coalesce((r.config ->> 'hours')::int, 24));
    elsif r.trigger = 'client_inactive' then
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'client_inactive', c.id, c.id,
          'inactive:' || c.id || ':' || to_char(now(), 'IYYY-IW'), r.id)), 0) into v_total
      from public.clients c
      where c.organization_id = r.organization_id and c.status = 'active' and c.user_id is not null
        and coalesce(c.last_activity_at, c.created_at) < now() - make_interval(days => coalesce((r.config ->> 'days')::int, 7));
    elsif r.trigger = 'client_birthday' and (now() at time zone r.tz)::time >= time '08:00' then
      -- Geburtstag (29.02. wird in Nicht-Schaltjahren am 28.02. gefeiert); erst ab 8 Uhr Ortszeit
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'client_birthday', c.id, c.id,
          'bday:' || c.id || ':' || extract(year from (now() at time zone r.tz))::int, r.id)), 0) into v_total
      from public.clients c
      where c.organization_id = r.organization_id and c.status = 'active' and c.birth_date is not null
        and private.is_anniversary_day(c.birth_date, (now() at time zone r.tz)::date);
    elsif r.trigger = 'coaching_anniversary' and (now() at time zone r.tz)::time >= time '08:00' then
      -- Jahrestag des Coaching-Starts (Startdatum, sonst Anlagedatum), ab dem ersten vollen Jahr
      select v_total + coalesce(sum(private.enqueue_run(c.organization_id, 'coaching_anniversary', c.id, c.id,
          'anniv:' || c.id || ':' || extract(year from (now() at time zone r.tz))::int, r.id)), 0) into v_total
      from public.clients c
      where c.organization_id = r.organization_id and c.status = 'active'
        and coalesce(c.coaching_start, (c.created_at at time zone r.tz)::date) <= (now() at time zone r.tz)::date - interval '1 year'
        and private.is_anniversary_day(coalesce(c.coaching_start, (c.created_at at time zone r.tz)::date), (now() at time zone r.tz)::date);
    end if;
  end loop;
  return v_total;
end $$;



create or replace function private.execute_automation_run(p_run public.automation_runs)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_auto public.automations; v_client public.clients; v_org public.organizations; a jsonb; v_done jsonb := coalesce(p_run.result -> 'actions', '[]'::jsonb);
  v_type text := p_run.trigger::text; v_link text; v_params jsonb; v_date text; v_conv uuid; v_uid uuid; v_tz text;
  v_cat text; v_assignee uuid; i int; n int; c jsonb; v_years int; v_res text;
begin
  select * into v_auto from public.automations where id = p_run.automation_id;
  if v_auto.id is null or not v_auto.enabled then return jsonb_build_object('skipped', 'disabled'); end if;
  select * into v_org from public.organizations where id = p_run.organization_id;
  if p_run.client_id is not null then select * into v_client from public.clients where id = p_run.client_id; end if;
  v_tz := coalesce(v_org.timezone, 'Europe/Berlin');

  -- Gegenstand prüfen (inzwischen erledigt → überspringen) und Kontext bestimmen
  case p_run.trigger
    when 'checkin_due', 'checkin_overdue' then
      if not exists (select 1 from public.checkins where id = p_run.subject_id and status = 'open') then return jsonb_build_object('skipped', 'resolved'); end if;
      select to_char(due_date, 'YYYY-MM-DD') into v_date from public.checkins where id = p_run.subject_id;
      v_cat := 'checkin';
    when 'appointment_upcoming' then
      if not exists (select 1 from public.appointments where id = p_run.subject_id and status = 'scheduled' and starts_at > now()) then return jsonb_build_object('skipped', 'resolved'); end if;
      select to_char(starts_at at time zone v_tz, 'YYYY-MM-DD HH24:MI') into v_date from public.appointments where id = p_run.subject_id;
      v_cat := 'appointment';
    when 'invitation_pending' then
      if not exists (select 1 from public.invitations where id = p_run.subject_id and accepted_at is null and revoked_at is null) then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    when 'contract_ending' then
      select to_char(coalesce(case when status = 'cancelled' then cancel_effective_date end, end_date), 'YYYY-MM-DD') into v_date from public.coaching_contracts where id = p_run.subject_id;
      v_cat := 'contract';
    when 'payment_failed' then
      if not exists (select 1 from public.coaching_payments where id = p_run.subject_id and status = 'failed') then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'payment';
    when 'plan_assigned', 'plan_starts' then
      if not exists (select 1 from public.program_assignments where id = p_run.subject_id and status in ('scheduled', 'active')) then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'training';
    when 'client_birthday' then
      if v_client.id is null or v_client.birth_date is null then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    when 'coaching_anniversary' then
      v_years := extract(year from age((now() at time zone v_tz)::date, coalesce(v_client.coaching_start, (v_client.created_at at time zone v_tz)::date)))::int;
      if v_client.id is null or v_years < 1 then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    else
      v_cat := 'client';
  end case;

  v_params := jsonb_build_object('name', case when v_client.id is not null then btrim(v_client.first_name || ' ' || coalesce(v_client.last_name, '')) end, 'date', v_date) || case when v_years is not null then jsonb_build_object('years', v_years) else '{}'::jsonb end;
  v_link := case p_run.trigger
    when 'checkin_due' then '/kunde/check-ins'
    when 'appointment_upcoming' then '/kunde/kalender'
    when 'plan_assigned' then '/kunde/training'
    when 'plan_starts' then '/kunde/training'
    else null end;

  -- Bedingungen (alle müssen erfüllt sein); werden bei jeder Fortsetzung erneut geprüft
  for c in select * from jsonb_array_elements(coalesce(v_auto.conditions, '[]'::jsonb)) loop
    if not private.automation_condition_ok(c, v_client) then
      return jsonb_build_object('skipped', 'conditions', 'actions', v_done);
    end if;
  end loop;

  n := jsonb_array_length(v_auto.actions);
  for i in coalesce(p_run.next_step, 0) .. n - 1 loop
    a := v_auto.actions -> i;
    if coalesce((a ->> 'enabled')::boolean, true) = false then continue; end if;
    -- Bedingter Schritt (Verzweigung): nur ausführen, wenn die Schritt-Bedingung zutrifft
    if a ? 'when' and not private.automation_condition_ok(a -> 'when', v_client) then
      v_done := v_done || to_jsonb((a ->> 'type') || ':condition'); continue;
    end if;
    if (a ->> 'type') = 'wait' then
      return jsonb_build_object('waiting', now() + make_interval(hours => (a ->> 'hours')::int), 'next_step', i + 1, 'actions', v_done || '"wait"'::jsonb);
    end if;
    case a ->> 'type'
      when 'notify_client' then
        if v_client.user_id is null then v_done := v_done || '"notify_client:no_account"'::jsonb; continue; end if;
        perform private.notify(v_client.user_id, p_run.organization_id, v_cat, 'client.' || v_type, v_params - 'name', v_link, 'run:' || p_run.id || ':' || i);
        v_done := v_done || '"notify_client"'::jsonb;
      when 'notify_coach' then
        for v_uid in select private.coach_recipients(p_run.organization_id, p_run.client_id) loop
          perform private.notify(v_uid, p_run.organization_id, v_cat, 'coach.' || v_type, v_params,
            case when p_run.trigger = 'payment_failed' then '/app/zahlungen/' || p_run.subject_id
                 when p_run.trigger = 'contract_ending' then '/app/vertraege/' || p_run.subject_id
                 when p_run.trigger in ('checkin_overdue', 'checkin_due') then '/app/check-ins/' || p_run.subject_id
                 when p_run.client_id is not null then '/app/kunden/' || p_run.client_id end,
            'run:' || p_run.id || ':' || i);
        end loop;
        v_done := v_done || '"notify_coach"'::jsonb;
      when 'message_client' then
        v_conv := case when v_client.id is not null then private.automation_conversation(v_client) end;
        if v_conv is null then v_done := v_done || '"message_client:no_account"'::jsonb; continue; end if;
        insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, system_key)
        values (gen_random_uuid(), v_conv, p_run.organization_id, null, 'system', replace(private.render_template(a ->> 'template', v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')), 'automation');
        v_done := v_done || '"message_client"'::jsonb;
      when 'email_client' then
        if v_client.user_id is null then v_done := v_done || '"email_client:no_account"'::jsonb; continue; end if;
        insert into public.email_outbox (organization_id, run_id, to_user_id, subject_key, subject_params, body)
        values (p_run.organization_id, p_run.id, v_client.user_id, 'emails.automation.subject', jsonb_build_object('organization', v_org.name),
          replace(private.render_template(a ->> 'template', v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')));
        v_done := v_done || '"email_client"'::jsonb;
      when 'create_task' then
        select m.user_id into v_assignee from public.coach_client_assignments x
          join public.organization_members m on m.id = x.member_id and m.status = 'active'
          where p_run.client_id is not null and x.client_id = p_run.client_id order by x.is_primary desc limit 1;
        insert into public.tasks (organization_id, client_id, assignee_user_id, audience, title, due_at, source_type, source_id)
        values (p_run.organization_id, p_run.client_id, v_assignee, 'team', replace(private.render_template(a ->> 'title', v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')),
          now() + make_interval(days => coalesce((a ->> 'dueDays')::int, 0)), 'automation', p_run.automation_id);
        v_done := v_done || '"create_task"'::jsonb;
      when 'request_testimonial' then
        if v_client.id is null then v_done := v_done || '"request_testimonial:no_client"'::jsonb; continue; end if;
        v_res := private.request_testimonial_core(v_client, null);
        v_done := v_done || to_jsonb('request_testimonial' || case when v_res = 'requested' then '' else ':' || v_res end);
      else null;
    end case;
  end loop;
  return jsonb_build_object('actions', v_done);
end $$;

create or replace function public.process_automation_runs(p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.automation_runs; v_result jsonb; v_done int := 0; v_failed int := 0; v_deferred int := 0; v_waiting int := 0; v_quiet timestamptz; v_client_facing boolean;
begin
  for r in
    select * from public.automation_runs
    where status = 'pending' and scheduled_for <= now()
    order by scheduled_for
    limit least(greatest(p_limit, 1), 1000)
    for update skip locked
  loop
    select exists (select 1 from public.automations a, jsonb_array_elements(a.actions) x
                   where a.id = r.automation_id and x ->> 'type' in ('notify_client', 'message_client', 'email_client', 'request_testimonial')) into v_client_facing;
    v_quiet := case when v_client_facing then private.quiet_until(r.organization_id) end;
    if v_quiet is not null then
      update public.automation_runs set scheduled_for = v_quiet where id = r.id;
      v_deferred := v_deferred + 1;
      continue;
    end if;
    update public.automation_runs set status = 'running', attempts = attempts + 1, started_at = now() where id = r.id;
    begin
      v_result := private.execute_automation_run(r);
      if v_result ? 'waiting' then
        update public.automation_runs set status = 'pending', attempts = 0, scheduled_for = (v_result ->> 'waiting')::timestamptz,
          next_step = (v_result ->> 'next_step')::int, result = v_result - 'waiting' - 'next_step', last_error = null where id = r.id;
        v_waiting := v_waiting + 1;
        continue;
      end if;
      update public.automation_runs set status = case when v_result ? 'skipped' then 'skipped'::public.automation_run_status else 'done'::public.automation_run_status end,
        result = v_result, finished_at = now(), last_error = null where id = r.id;
      v_done := v_done + 1;
    exception when others then
      -- Teilergebnisse werden zurückgerollt; Wiederholung mit exponentiellem Backoff, max. 5 Versuche
      update public.automation_runs set
        status = case when attempts >= 5 then 'failed'::public.automation_run_status else 'pending'::public.automation_run_status end,
        scheduled_for = now() + make_interval(mins => (power(2, least(attempts, 6)) * 5)::int),
        last_error = left(sqlerrm, 300), finished_at = case when attempts >= 5 then now() end
      where id = r.id;
      v_failed := v_failed + 1;
    end;
  end loop;
  return jsonb_build_object('done', v_done, 'failed', v_failed, 'deferred', v_deferred, 'waiting', v_waiting);
end $$;

create or replace function public.automation_preview(p_automation uuid, p_client uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_auto public.automations; v_client public.clients; c jsonb; a jsonb; i int := 0; v_conds jsonb := '[]'::jsonb;
  v_steps jsonb := '[]'::jsonb; v_all boolean := true; v_ok boolean; v_hours int := 0; v_reason text;
begin
  select * into v_auto from public.automations where id = p_automation;
  if v_auto.id is null or not private.has_permission(v_auto.organization_id, 'automations.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_client from public.clients where id = p_client and organization_id = v_auto.organization_id;
  if v_client.id is null or not private.can_staff_access_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  for c in select * from jsonb_array_elements(v_auto.conditions) loop
    v_ok := private.automation_condition_ok(c, v_client);
    v_all := v_all and v_ok;
    v_conds := v_conds || jsonb_build_object('condition', c, 'ok', v_ok);
  end loop;
  for a in select * from jsonb_array_elements(v_auto.actions) loop
    v_reason := null;
    if not v_all then v_reason := 'conditions';
    elsif coalesce((a ->> 'enabled')::boolean, true) = false then v_reason := 'disabled';
    elsif a ? 'when' and not private.automation_condition_ok(a -> 'when', v_client) then v_reason := 'condition';
    elsif (a ->> 'type') in ('notify_client', 'message_client', 'email_client', 'request_testimonial') and v_client.user_id is null then v_reason := 'no_account';
    end if;
    v_steps := v_steps || jsonb_build_object('index', i, 'type', a ->> 'type', 'runs', v_reason is null, 'reason', v_reason, 'after_hours', v_hours);
    if (a ->> 'type') = 'wait' and v_reason is null then v_hours := v_hours + (a ->> 'hours')::int; end if;
    i := i + 1;
  end loop;
  return jsonb_build_object('conditions', v_conds, 'conditions_ok', v_all, 'steps', v_steps);
end $$;
