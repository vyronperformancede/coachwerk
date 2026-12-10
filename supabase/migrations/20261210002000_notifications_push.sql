-- Phase 27: Benachrichtigungseinstellungen, Web-Push und Nachrichten-Benachrichtigungen.
-- * Einstellungen je Nutzer: Kanäle (E-Mail, Push) je Kategorie, persönliche Ruhezeiten mit Zeitzone.
--   In-App-Benachrichtigungen bleiben immer als Verlauf erhalten.
-- * Push-Abonnements je Gerät; Versand über eine Warteschlange (nur Systemjob/service_role).
--   Push-Texte sind generisch (Kategorie), nie Inhalte oder Namen.

-- ---------------------------------------------------------------------
-- Einstellungen
-- ---------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- {"message": {"email": true, "push": true}, ...}; fehlende Einträge = Standard (alles an)
  channels jsonb not null default '{}'::jsonb check (jsonb_typeof(channels) = 'object' and pg_column_size(channels) < 4000),
  quiet_enabled boolean not null default false,
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  timezone text not null default 'Europe/Berlin' check (char_length(timezone) <= 64),
  updated_at timestamptz not null default now()
);
create trigger notification_preferences_touch before update on public.notification_preferences for each row execute function private.touch_updated_at();

create or replace function private.validate_notification_preferences()
returns trigger language plpgsql set search_path = '' as $$
declare k text; v jsonb;
begin
  for k, v in select * from jsonb_each(new.channels) loop
    if k not in ('checkin', 'appointment', 'training', 'contract', 'payment', 'client', 'task', 'message', 'system')
       or jsonb_typeof(v) <> 'object'
       or exists (select 1 from jsonb_each(v) c where c.key not in ('email', 'push') or jsonb_typeof(c.value) <> 'boolean') then
      raise exception 'invalid_channels' using errcode = '22023';
    end if;
  end loop;
  if not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger notification_preferences_validate before insert or update on public.notification_preferences
  for each row execute function private.validate_notification_preferences();

alter table public.notification_preferences enable row level security;
create policy notification_preferences_own_read on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy notification_preferences_own_insert on public.notification_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy notification_preferences_own_update on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.notification_preferences to authenticated;

-- Kanal für Kategorie erlaubt? (Standard: an)
create or replace function private.channel_enabled(p_user uuid, p_category text, p_channel text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (channels -> p_category ->> p_channel)::boolean from public.notification_preferences where user_id = p_user), true);
$$;

-- Ende der persönlichen Ruhezeit (oder null, wenn gerade keine Ruhezeit ist)
create or replace function private.user_quiet_until(p_user uuid)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare s public.notification_preferences; v_local timestamp; v_t time; v_end timestamp;
begin
  select * into s from public.notification_preferences where user_id = p_user;
  if s.user_id is null or not s.quiet_enabled or s.quiet_start = s.quiet_end then return null; end if;
  v_local := now() at time zone s.timezone;
  v_t := v_local::time;
  if s.quiet_start < s.quiet_end then
    if v_t >= s.quiet_start and v_t < s.quiet_end then v_end := v_local::date + s.quiet_end; end if;
  else
    if v_t >= s.quiet_start then v_end := v_local::date + 1 + s.quiet_end;
    elsif v_t < s.quiet_end then v_end := v_local::date + s.quiet_end; end if;
  end if;
  return case when v_end is null then null else v_end at time zone s.timezone end;
end $$;

-- ---------------------------------------------------------------------
-- Push-Abonnements (je Gerät/Browser)
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth_secret text not null check (char_length(auth_secret) between 8 and 100),
  device_label text check (char_length(device_label) <= 80),
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failure_count int not null default 0
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
create trigger push_subscriptions_protect before update on public.push_subscriptions for each row
  execute function private.protect_columns('id', 'user_id', 'created_at');
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_own_read on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_subscriptions_own_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
-- Anlegen/Übernehmen nur per RPC (Endpunkt kann zuvor einem anderen Konto auf demselben Gerät gehört haben)
grant select, delete on public.push_subscriptions to authenticated;

create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from public.push_subscriptions where user_id = v_uid) >= 10
     and not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint) then
    raise exception 'too_many_devices' using errcode = '22023';
  end if;
  -- Gleicher Endpunkt = gleiches Gerät: Zuordnung geht an das aktuell angemeldete Konto über
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_secret, device_label)
  values (v_uid, p_endpoint, p_p256dh, p_auth, nullif(btrim(p_label), ''))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth_secret = excluded.auth_secret,
    device_label = excluded.device_label, failure_count = 0, created_at = now();
end $$;
-- user_id ist per protect_columns geschützt; die Übernahme oben läuft als Funktionsbesitzer (current_user) und ist daher zulässig
revoke execute on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Push-Warteschlange (nur service_role)
-- ---------------------------------------------------------------------
create table public.push_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (notification_id)
);
create index push_outbox_queue_idx on public.push_outbox (next_attempt_at) where status = 'pending';
alter table public.push_outbox enable row level security;
-- keine Policies: kein Zugriff für API-Rollen

create or replace function private.notifications_enqueue_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.channel_enabled(new.user_id, new.category, 'push')
     and exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    insert into public.push_outbox (notification_id, user_id, next_attempt_at)
    values (new.id, new.user_id, coalesce(private.user_quiet_until(new.user_id), now()))
    on conflict (notification_id) do nothing;
  end if;
  return null;
end $$;
create trigger notifications_enqueue_push after insert on public.notifications for each row execute function private.notifications_enqueue_push();

create or replace function public.claim_push_outbox(p_limit int default 50)
returns table (id uuid, user_id uuid, category text, link text, locale text, subscriptions jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    select o.id from public.push_outbox o
    where o.status = 'pending' and o.next_attempt_at <= now()
    order by o.next_attempt_at limit least(greatest(p_limit, 1), 500)
    for update skip locked
  ), u as (
    update public.push_outbox o set status = 'sending', attempts = o.attempts + 1 from c where o.id = c.id returning o.*
  )
  select u.id, u.user_id, n.category, n.link, coalesce(p.locale, 'de'),
    (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth_secret)), '[]'::jsonb)
       from public.push_subscriptions s where s.user_id = u.user_id)
  from u join public.notifications n on n.id = u.notification_id
  left join public.profiles p on p.id = u.user_id;
end $$;

create or replace function public.complete_push(p_id uuid, p_ok boolean, p_gone uuid[] default '{}', p_delivered uuid[] default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Abgelaufene Abonnements (404/410) entfernen
  delete from public.push_subscriptions where id = any (p_gone);
  update public.push_subscriptions set last_success_at = now(), failure_count = 0 where id = any (p_delivered);
  update public.push_outbox set
    status = case when p_ok then 'sent' when attempts >= 3 then 'failed' else 'pending' end,
    sent_at = case when p_ok then now() end,
    next_attempt_at = case when p_ok then next_attempt_at else now() + make_interval(mins => 5 * attempts) end
  where id = p_id;
end $$;

revoke execute on function public.claim_push_outbox(int) from public, anon, authenticated;
revoke execute on function public.complete_push(uuid, boolean, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.claim_push_outbox(int) to service_role;
grant execute on function public.complete_push(uuid, boolean, uuid[], uuid[]) to service_role;

-- ---------------------------------------------------------------------
-- E-Mail-Einstellungen respektieren (Automatisierungs-E-Mails an Kunden)
-- ---------------------------------------------------------------------
create or replace function private.email_outbox_respect_preferences()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_trigger public.automation_trigger; v_cat text;
begin
  if new.to_user_id is null then return new; end if;
  select trigger into v_trigger from public.automation_runs where id = new.run_id;
  v_cat := case v_trigger
    when 'checkin_due' then 'checkin' when 'checkin_overdue' then 'checkin'
    when 'appointment_upcoming' then 'appointment'
    when 'plan_assigned' then 'training' when 'plan_starts' then 'training'
    when 'contract_ending' then 'contract' when 'payment_failed' then 'payment'
    else 'client' end;
  if not private.channel_enabled(new.to_user_id, v_cat, 'email') then
    new.status := 'cancelled';
  else
    -- Persönliche Ruhezeit: Versand verschieben
    new.next_attempt_at := greatest(new.next_attempt_at, coalesce(private.user_quiet_until(new.to_user_id), new.next_attempt_at));
  end if;
  return new;
end $$;
create trigger email_outbox_preferences before insert on public.email_outbox for each row execute function private.email_outbox_respect_preferences();

-- ---------------------------------------------------------------------
-- Neue Chat-Nachricht → In-App-Benachrichtigung (ohne Inhalt/Absender), höchstens eine ungelesene je Unterhaltung
-- ---------------------------------------------------------------------
create or replace function private.messages_notify_members()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m record; v_link text;
begin
  if new.sender_id is null and new.system_key is distinct from 'automation' then return null; end if;
  for m in
    select cm.user_id, cm.client_id from public.conversation_members cm
    where cm.conversation_id = new.conversation_id and cm.left_at is null and not cm.muted
      and cm.user_id is distinct from new.sender_id
  loop
    v_link := case when m.client_id is not null then '/kunde/nachrichten/' else '/app/nachrichten/' end || new.conversation_id;
    if not exists (select 1 from public.notifications n where n.user_id = m.user_id and n.read_at is null and n.category = 'message' and n.link = v_link) then
      perform private.notify(m.user_id, new.organization_id, 'message', 'message.new', '{}'::jsonb, v_link, 'msg:' || new.id);
    end if;
  end loop;
  return null;
end $$;
create trigger messages_notify_members after insert on public.messages for each row execute function private.messages_notify_members();

-- Gelesene Unterhaltung → zugehörige Nachrichten-Benachrichtigung als gelesen markieren
create or replace function private.conversation_read_clears_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications set read_at = now()
  where user_id = new.user_id and category = 'message' and read_at is null
    and (link = '/kunde/nachrichten/' || new.conversation_id or link = '/app/nachrichten/' || new.conversation_id);
  return null;
end $$;
create trigger conversation_reads_clear_notification after insert or update on public.conversation_reads
  for each row execute function private.conversation_read_clears_notification();
