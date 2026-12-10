-- Automatisierungen v2 (Erweiterung §20): Bedingungen, Wartezeiten, mehrstufige Abläufe mit bedingten Schritten
-- (Verzweigung), Testmodus (Probelauf ohne Versand). Ausführung bleibt ausschließlich Systemjob (service_role).

alter table public.automations add column conditions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(conditions) = 'array' and jsonb_array_length(conditions) <= 5);
alter table public.automations drop constraint automations_actions_check;
alter table public.automations add constraint automations_actions_check
  check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) between 1 and 12);
alter table public.automation_runs add column next_step int not null default 0 check (next_step between 0 and 12);

-- Bedingung prüfen: {"kind": "...", "value": "...", "negate": bool}
create or replace function private.automation_condition_ok(p_cond jsonb, p_client public.clients)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_kind text := p_cond ->> 'kind'; v text := p_cond ->> 'value'; r boolean;
begin
  if p_client.id is null then return false; end if;
  case v_kind
    when 'has_account' then r := (p_client.user_id is not null) = (v = 'true');
    when 'client_status' then r := p_client.status::text = v;
    when 'client_tag' then r := exists (select 1 from unnest(coalesce(p_client.tags, '{}'::text[])) t where lower(t) = lower(v));
    when 'client_group' then r := exists (select 1 from public.client_group_members g where g.group_id::text = v and g.client_id = p_client.id);
    when 'active_contract' then r := exists (select 1 from public.coaching_contracts k where k.client_id = p_client.id and k.status = 'active') = (v = 'true');
    else r := false;
  end case;
  if coalesce((p_cond ->> 'negate')::boolean, false) then r := not r; end if;
  return r;
end $$;

create or replace function private.automation_condition_valid(p_cond jsonb, p_org uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_kind text := p_cond ->> 'kind'; v text := p_cond ->> 'value';
begin
  if jsonb_typeof(p_cond) <> 'object' or v is null or char_length(v) > 60 then return false; end if;
  if p_cond ? 'negate' and jsonb_typeof(p_cond -> 'negate') <> 'boolean' then return false; end if;
  return case v_kind
    when 'has_account' then v in ('true', 'false')
    when 'active_contract' then v in ('true', 'false')
    when 'client_status' then v in ('prospect', 'invited', 'onboarding', 'active', 'paused', 'cancelled', 'completed', 'archived')
    when 'client_tag' then char_length(btrim(v)) between 1 and 60
    when 'client_group' then exists (select 1 from public.client_groups g where g.id::text = v and g.organization_id = p_org)
    else false end;
end $$;

create or replace function private.validate_automation()
returns trigger language plpgsql set search_path = '' as $$
declare a jsonb; c jsonb; v_days int; v_hours int; v_real int := 0;
begin
  for a in select * from jsonb_array_elements(new.actions) loop
    if jsonb_typeof(a) <> 'object' or (a ->> 'type') not in ('notify_coach', 'notify_client', 'message_client', 'email_client', 'create_task', 'wait') then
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

create or replace function private.execute_automation_run(p_run public.automation_runs)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_auto public.automations; v_client public.clients; v_org public.organizations; a jsonb; v_done jsonb := coalesce(p_run.result -> 'actions', '[]'::jsonb);
  v_type text := p_run.trigger::text; v_link text; v_params jsonb; v_date text; v_conv uuid; v_uid uuid; v_tz text;
  v_cat text; v_assignee uuid; i int; n int; c jsonb;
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
    else
      v_cat := 'client';
  end case;

  v_params := jsonb_build_object('name', case when v_client.id is not null then btrim(v_client.first_name || ' ' || coalesce(v_client.last_name, '')) end, 'date', v_date);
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
        values (gen_random_uuid(), v_conv, p_run.organization_id, null, 'system', private.render_template(a ->> 'template', v_client, v_org, v_date), 'automation');
        v_done := v_done || '"message_client"'::jsonb;
      when 'email_client' then
        if v_client.user_id is null then v_done := v_done || '"email_client:no_account"'::jsonb; continue; end if;
        insert into public.email_outbox (organization_id, run_id, to_user_id, subject_key, subject_params, body)
        values (p_run.organization_id, p_run.id, v_client.user_id, 'emails.automation.subject', jsonb_build_object('organization', v_org.name),
          private.render_template(a ->> 'template', v_client, v_org, v_date));
        v_done := v_done || '"email_client"'::jsonb;
      when 'create_task' then
        select m.user_id into v_assignee from public.coach_client_assignments x
          join public.organization_members m on m.id = x.member_id and m.status = 'active'
          where p_run.client_id is not null and x.client_id = p_run.client_id order by x.is_primary desc limit 1;
        insert into public.tasks (organization_id, client_id, assignee_user_id, audience, title, due_at, source_type, source_id)
        values (p_run.organization_id, p_run.client_id, v_assignee, 'team', private.render_template(a ->> 'title', v_client, v_org, v_date),
          now() + make_interval(days => coalesce((a ->> 'dueDays')::int, 0)), 'automation', p_run.automation_id);
        v_done := v_done || '"create_task"'::jsonb;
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
                   where a.id = r.automation_id and x ->> 'type' in ('notify_client', 'message_client', 'email_client')) into v_client_facing;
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

-- Testmodus: Probelauf für einen Kunden, ohne etwas auszuführen oder zu versenden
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
    elsif (a ->> 'type') in ('notify_client', 'message_client', 'email_client') and v_client.user_id is null then v_reason := 'no_account';
    end if;
    v_steps := v_steps || jsonb_build_object('index', i, 'type', a ->> 'type', 'runs', v_reason is null, 'reason', v_reason, 'after_hours', v_hours);
    if (a ->> 'type') = 'wait' and v_reason is null then v_hours := v_hours + (a ->> 'hours')::int; end if;
    i := i + 1;
  end loop;
  return jsonb_build_object('conditions', v_conds, 'conditions_ok', v_all, 'steps', v_steps);
end $$;
revoke execute on function public.automation_preview(uuid, uuid) from public, anon;
grant execute on function public.automation_preview(uuid, uuid) to authenticated;
revoke execute on function public.process_automation_runs(int) from public, anon, authenticated;
grant execute on function public.process_automation_runs(int) to service_role;
