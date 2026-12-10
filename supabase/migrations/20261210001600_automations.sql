-- Automatisierungen, In-App-Benachrichtigungen und E-Mail-Ausgang.
-- * Regeln je Organisation (Auslöser + Aktionen), aktivierbar/bearbeitbar durch das Team (automations.manage).
-- * Job-Queue `automation_runs`: Duplikatschutz (dedupe_key), Wiederholungsversuche mit Backoff, Protokoll, Ruhezeiten.
-- * Verarbeitung ausschließlich durch Systemjobs (service_role). Benachrichtigungen enthalten nur Übersetzungsschlüssel
--   und unkritische Parameter; E-Mail-Betreffe sind generisch (keine sensiblen Inhalte).

-- Automatisierte Systemnachrichten im Chat
alter table public.messages drop constraint messages_system_key_check;
alter table public.messages add constraint messages_system_key_check check (system_key in ('welcome', 'away', 'automation'));

-- ---------------------------------------------------------------------
-- In-App-Benachrichtigungen
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('checkin', 'appointment', 'training', 'contract', 'payment', 'client', 'task', 'message', 'system')),
  -- Übersetzungsschlüssel (notifications.types.*) und Parameter; keine Gesundheitsdaten
  type_key text not null check (type_key ~ '^[a-z_]+\.[a-z_]+$'),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object' and pg_column_size(params) < 2000),
  link text check (link ~ '^/[A-Za-z0-9/_?=&.-]*$' and char_length(link) <= 300),
  dedupe_key text check (char_length(dedupe_key) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);
create trigger notifications_protect before update on public.notifications for each row
  execute function private.protect_columns('id', 'organization_id', 'user_id', 'category', 'type_key', 'params', 'link', 'dedupe_key', 'created_at');
alter table public.notifications enable row level security;
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_own_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
grant select, update, delete on public.notifications to authenticated;

create or replace function private.notify(p_user uuid, p_org uuid, p_category text, p_type text, p_params jsonb, p_link text, p_dedupe text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, organization_id, category, type_key, params, link, dedupe_key)
  values (p_user, p_org, p_category, p_type, coalesce(p_params, '{}'::jsonb), p_link, p_dedupe)
  on conflict (user_id, dedupe_key) do nothing;
$$;

create or replace function public.mark_all_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = (select auth.uid()) and read_at is null;
$$;
revoke execute on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- ---------------------------------------------------------------------
-- Automatisierungen
-- ---------------------------------------------------------------------
create type public.automation_trigger as enum (
  'client_joined', 'invitation_pending', 'checkin_due', 'checkin_overdue', 'plan_assigned', 'plan_starts',
  'contract_ending', 'appointment_upcoming', 'payment_failed', 'coaching_completed', 'client_inactive'
);
create type public.automation_run_status as enum ('pending', 'running', 'done', 'skipped', 'failed');

create table public.automation_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  quiet_hours_enabled boolean not null default true,
  quiet_start time not null default '21:00',
  quiet_end time not null default '08:00',
  updated_at timestamptz not null default now()
);
create trigger automation_settings_touch before update on public.automation_settings for each row execute function private.touch_updated_at();

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  trigger public.automation_trigger not null,
  name text not null check (char_length(name) between 1 and 120),
  enabled boolean not null default false,
  -- Vorlagen-Automatisierung (bei Organisationsanlage erzeugt, nicht löschbar)
  is_system boolean not null default false,
  -- z. B. {"days": 3} oder {"hours": 24}
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  -- [{"type": "notify_coach"}, {"type": "message_client", "template": "…"}, {"type": "create_task", "title": "…", "dueDays": 2}]
  actions jsonb not null check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) between 1 and 5),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index automations_org_trigger_idx on public.automations (organization_id, trigger) where enabled;
create trigger automations_touch before update on public.automations for each row execute function private.touch_updated_at();
create trigger automations_protect before update on public.automations for each row
  execute function private.protect_columns('id', 'organization_id', 'trigger', 'is_system', 'created_by', 'created_at');

-- Invoker-Trigger: Tarifprüfung nur für direkte Nutzeränderungen (Vorlagen-Seeding läuft als Funktionsbesitzer)
create or replace function private.validate_automation()
returns trigger language plpgsql set search_path = '' as $$
declare a jsonb; v_days int; v_hours int;
begin
  for a in select * from jsonb_array_elements(new.actions) loop
    if jsonb_typeof(a) <> 'object' or (a ->> 'type') not in ('notify_coach', 'notify_client', 'message_client', 'email_client', 'create_task') then
      raise exception 'invalid_action' using errcode = '22023';
    end if;
    if (a ->> 'type') in ('message_client', 'email_client') and (coalesce(char_length(btrim(a ->> 'template')), 0) not between 1 and 2000) then
      raise exception 'invalid_template' using errcode = '22023';
    end if;
    if (a ->> 'type') = 'create_task' and (coalesce(char_length(btrim(a ->> 'title')), 0) not between 1 and 200
        or coalesce((a ->> 'dueDays')::int, 0) not between 0 and 60) then
      raise exception 'invalid_task' using errcode = '22023';
    end if;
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
create trigger automations_validate before insert or update on public.automations for each row execute function private.validate_automation();

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  automation_id uuid not null references public.automations (id) on delete cascade,
  trigger public.automation_trigger not null,
  client_id uuid references public.clients (id) on delete cascade,
  subject_id uuid,
  dedupe_key text not null check (char_length(dedupe_key) <= 200),
  status public.automation_run_status not null default 'pending',
  attempts int not null default 0,
  scheduled_for timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now(),
  unique (automation_id, dedupe_key)
);
create index automation_runs_queue_idx on public.automation_runs (scheduled_for) where status = 'pending';
create index automation_runs_org_idx on public.automation_runs (organization_id, created_at desc);

-- E-Mail-Ausgang (Versand durch Server-Job über SMTP). Betreff generisch, Inhalt aus Vorlage des Coaches.
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  run_id uuid references public.automation_runs (id) on delete set null,
  to_user_id uuid references auth.users (id) on delete cascade,
  subject_key text not null check (subject_key ~ '^[a-z_.]+$'),
  subject_params jsonb not null default '{}'::jsonb,
  body text not null check (char_length(body) between 1 and 8000),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  created_at timestamptz not null default now()
);
create index email_outbox_queue_idx on public.email_outbox (next_attempt_at) where status = 'pending';

alter table public.automation_settings enable row level security;
alter table public.automations enable row level security;
alter table public.automation_runs enable row level security;
alter table public.email_outbox enable row level security;

create policy automation_settings_read on public.automation_settings for select to authenticated using (private.has_permission(organization_id, 'automations.manage'));
create policy automation_settings_write on public.automation_settings for update to authenticated
  using (private.has_permission(organization_id, 'automations.manage')) with check (private.has_permission(organization_id, 'automations.manage'));
create policy automations_read on public.automations for select to authenticated using (private.has_permission(organization_id, 'automations.manage'));
create policy automations_insert on public.automations for insert to authenticated with check (private.has_permission(organization_id, 'automations.manage'));
create policy automations_update on public.automations for update to authenticated
  using (private.has_permission(organization_id, 'automations.manage')) with check (private.has_permission(organization_id, 'automations.manage'));
create policy automations_delete on public.automations for delete to authenticated using (private.has_permission(organization_id, 'automations.manage') and not is_system);
create policy automation_runs_read on public.automation_runs for select to authenticated using (private.has_permission(organization_id, 'automations.manage'));
create policy email_outbox_read on public.email_outbox for select to authenticated using (private.has_permission(organization_id, 'automations.manage'));

grant select, update on public.automation_settings to authenticated;
grant select, insert, update, delete on public.automations to authenticated;
grant select on public.automation_runs to authenticated;
grant select on public.email_outbox to authenticated;

-- ---------------------------------------------------------------------
-- Vorlagen je Organisation
-- ---------------------------------------------------------------------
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
    (p_org, 'client_inactive', 'Kunde länger inaktiv', true, true, '{"days":7}', '[{"type":"notify_coach"}]');
end $$;

create or replace function private.organizations_seed_automations()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_automations(new.id);
  return new;
end $$;
create trigger organizations_seed_automations after insert on public.organizations for each row execute function private.organizations_seed_automations();
select private.seed_automations(id) from public.organizations;

-- ---------------------------------------------------------------------
-- Einreihen
-- ---------------------------------------------------------------------
create or replace function private.enqueue_run(p_org uuid, p_trigger public.automation_trigger, p_client uuid, p_subject uuid, p_dedupe text, p_automation uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  insert into public.automation_runs (organization_id, automation_id, trigger, client_id, subject_id, dedupe_key)
  select a.organization_id, a.id, a.trigger, p_client, p_subject, p_dedupe
  from public.automations a
  where a.organization_id = p_org and a.trigger = p_trigger and a.enabled and (p_automation is null or a.id = p_automation)
    and private.org_has_feature(p_org, 'automations')
  on conflict (automation_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Ereignisgesteuerte Auslöser
create or replace function private.automation_events_clients()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and old.user_id is null then
    perform private.enqueue_run(new.organization_id, 'client_joined', new.id, new.id, 'joined:' || new.id);
  end if;
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform private.enqueue_run(new.organization_id, 'coaching_completed', new.id, new.id, 'completed:' || new.id || ':' || current_date);
  end if;
  return new;
end $$;
create trigger clients_automation_events after update on public.clients for each row execute function private.automation_events_clients();

create or replace function private.automation_events_assignments()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.enqueue_run(new.organization_id, 'plan_assigned', new.client_id, new.id, 'assigned:' || new.id);
  return new;
end $$;
create trigger program_assignments_automation_events after insert on public.program_assignments for each row execute function private.automation_events_assignments();

create or replace function private.automation_events_payments()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'failed' and old.status is distinct from 'failed' then
    perform private.enqueue_run(new.organization_id, 'payment_failed', new.client_id, new.id, 'payfail:' || new.id || ':' || new.failure_count);
  end if;
  return new;
end $$;
create trigger coaching_payments_automation_events after update on public.coaching_payments for each row execute function private.automation_events_payments();

-- Zeitgesteuerte Auslöser (Systemjob, z. B. alle 5–15 Minuten)
create or replace function public.enqueue_automation_runs()
returns int language plpgsql security definer set search_path = '' as $$
declare v_total int := 0; r record;
begin
  for r in
    select a.id, a.organization_id, a.trigger, a.config, coalesce(o.timezone, 'Europe/Berlin') as tz
    from public.automations a join public.organizations o on o.id = a.organization_id and o.status = 'active'
    where a.enabled and a.trigger in ('invitation_pending', 'checkin_due', 'checkin_overdue', 'plan_starts', 'contract_ending', 'appointment_upcoming', 'client_inactive')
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
    end if;
  end loop;
  return v_total;
end $$;

-- ---------------------------------------------------------------------
-- Ausführen
-- ---------------------------------------------------------------------
create or replace function private.render_template(p_tpl text, p_client public.clients, p_org public.organizations, p_date text)
returns text language sql stable security definer set search_path = '' as $$
  select left(replace(replace(replace(replace(replace(p_tpl,
    '{vorname}', coalesce(p_client.first_name, '')),
    '{nachname}', coalesce(p_client.last_name, '')),
    '{organisation}', coalesce(p_org.name, '')),
    '{datum}', coalesce(p_date, '')),
    '{coach}', coalesce((
      select p.full_name from public.coach_client_assignments a
      join public.organization_members m on m.id = a.member_id and m.status = 'active'
      join public.profiles p on p.id = m.user_id
      where a.client_id = p_client.id order by a.is_primary desc limit 1), p_org.name, '')), 8000);
$$;

-- Empfänger auf Coach-Seite: zugewiesene aktive Coaches, sonst Inhaber
create or replace function private.coach_recipients(p_org uuid, p_client uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct m.user_id from public.coach_client_assignments a
  join public.organization_members m on m.id = a.member_id and m.status = 'active'
  where p_client is not null and a.client_id = p_client
  union
  select m.user_id from public.organization_members m
  where m.organization_id = p_org and m.role = 'owner' and m.status = 'active'
    and not exists (select 1 from public.coach_client_assignments a join public.organization_members x on x.id = a.member_id and x.status = 'active' where p_client is not null and a.client_id = p_client);
$$;

create or replace function private.automation_conversation(p_client public.clients)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_conv uuid;
begin
  if p_client.user_id is null then return null; end if;
  select id into v_conv from public.conversations where client_id = p_client.id and kind = 'direct';
  if v_conv is null then
    v_conv := gen_random_uuid();
    insert into public.conversations (id, organization_id, kind, client_id) values (v_conv, p_client.organization_id, 'direct', p_client.id);
    perform private.add_conversation_member(v_conv, p_client.user_id, p_client.id, 'member');
    perform private.add_conversation_member(v_conv, m.user_id, null, 'admin')
    from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
    where a.client_id = p_client.id;
  end if;
  return v_conv;
end $$;

create or replace function private.execute_automation_run(p_run public.automation_runs)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_auto public.automations; v_client public.clients; v_org public.organizations; a jsonb; v_done jsonb := '[]'::jsonb;
  v_type text := p_run.trigger::text; v_link text; v_params jsonb; v_date text; v_conv uuid; v_uid uuid; v_tz text;
  v_cat text; v_assignee uuid;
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

  for a in select * from jsonb_array_elements(v_auto.actions) loop
    if coalesce((a ->> 'enabled')::boolean, true) = false then continue; end if;
    case a ->> 'type'
      when 'notify_client' then
        if v_client.user_id is null then v_done := v_done || '"notify_client:no_account"'::jsonb; continue; end if;
        perform private.notify(v_client.user_id, p_run.organization_id, v_cat, 'client.' || v_type, v_params - 'name', v_link, 'run:' || p_run.id);
        v_done := v_done || '"notify_client"'::jsonb;
      when 'notify_coach' then
        for v_uid in select private.coach_recipients(p_run.organization_id, p_run.client_id) loop
          perform private.notify(v_uid, p_run.organization_id, v_cat, 'coach.' || v_type, v_params,
            case when p_run.trigger = 'payment_failed' then '/app/zahlungen/' || p_run.subject_id
                 when p_run.trigger = 'contract_ending' then '/app/vertraege/' || p_run.subject_id
                 when p_run.trigger in ('checkin_overdue', 'checkin_due') then '/app/check-ins/' || p_run.subject_id
                 when p_run.client_id is not null then '/app/kunden/' || p_run.client_id end,
            'run:' || p_run.id);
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
    end case;
  end loop;
  return jsonb_build_object('actions', v_done);
end $$;

-- Ruhezeit der Organisation? Dann Zeitpunkt des Endes (für kundenseitige Aktionen)
create or replace function private.quiet_until(p_org uuid)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare s public.automation_settings; v_tz text; v_local timestamp; v_t time; v_end timestamp;
begin
  select * into s from public.automation_settings where organization_id = p_org;
  if s.organization_id is null or not s.quiet_hours_enabled or s.quiet_start = s.quiet_end then return null; end if;
  select coalesce(timezone, 'Europe/Berlin') into v_tz from public.organizations where id = p_org;
  v_local := now() at time zone v_tz;
  v_t := v_local::time;
  if s.quiet_start < s.quiet_end then
    if v_t >= s.quiet_start and v_t < s.quiet_end then v_end := v_local::date + s.quiet_end; end if;
  else
    if v_t >= s.quiet_start then v_end := v_local::date + 1 + s.quiet_end;
    elsif v_t < s.quiet_end then v_end := v_local::date + s.quiet_end; end if;
  end if;
  return case when v_end is null then null else v_end at time zone v_tz end;
end $$;

create or replace function public.process_automation_runs(p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.automation_runs; v_result jsonb; v_done int := 0; v_failed int := 0; v_deferred int := 0; v_quiet timestamptz; v_client_facing boolean;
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
  return jsonb_build_object('done', v_done, 'failed', v_failed, 'deferred', v_deferred);
end $$;

-- E-Mails für den Versand reservieren (Server-Job); liefert Empfängeradresse nur an den Systemjob
create or replace function public.claim_email_outbox(p_limit int default 20)
returns table (id uuid, email text, locale text, subject_key text, subject_params jsonb, body text, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    select o.id from public.email_outbox o
    where o.status = 'pending' and o.next_attempt_at <= now()
    order by o.next_attempt_at limit least(greatest(p_limit, 1), 200)
    for update skip locked
  )
  update public.email_outbox o set status = 'sending', attempts = o.attempts + 1
  from c where o.id = c.id
  returning o.id, (select u.email::text from auth.users u where u.id = o.to_user_id),
    coalesce((select p.locale from public.profiles p where p.id = o.to_user_id), 'de'), o.subject_key, o.subject_params, o.body, o.attempts;
end $$;

create or replace function public.complete_email(p_id uuid, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.email_outbox set
    status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'pending' end,
    sent_at = case when p_ok then now() end,
    next_attempt_at = now() + make_interval(mins => (power(2, least(attempts, 6)) * 5)::int),
    last_error = case when p_ok then null else left(p_error, 300) end
  where id = p_id;
$$;

revoke execute on function public.enqueue_automation_runs() from public, anon, authenticated;
revoke execute on function public.process_automation_runs(int) from public, anon, authenticated;
revoke execute on function public.claim_email_outbox(int) from public, anon, authenticated;
revoke execute on function public.complete_email(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.enqueue_automation_runs() to service_role;
grant execute on function public.process_automation_runs(int) to service_role;
grant execute on function public.claim_email_outbox(int) to service_role;
grant execute on function public.complete_email(uuid, boolean, text) to service_role;
grant execute on all functions in schema private to authenticated;
