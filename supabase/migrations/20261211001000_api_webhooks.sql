-- Öffentliche REST-API (v1) und ausgehende Webhooks (Erweiterung §21).
-- * API-Schlüssel je Organisation: nur Hash gespeichert, Bereiche (Scopes), Live-/Testmodus, Ablauf, Widerruf.
-- * Rate-Limit je Schlüssel und Minute (atomar in der Datenbank, funktioniert über mehrere Serverinstanzen).
-- * Anfrageprotokoll ohne Query-Strings und ohne Inhalte; Aufbewahrung 30 Tage.
-- * Webhooks: HTTPS-Ziele, signiert (HMAC-SHA256), Wiederholungen mit Backoff, Zustellprotokoll.
-- * Gesundheitsdaten (Check-ins, Messwerte, Ernährung, Training, Fotos, Anamnese, Ziele, freie Felder) sind
--   bewusst NICHT über API oder Webhooks verfügbar.
-- Verwaltung nur mit organization.manage und Tarif-Funktion "integrations".

create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  prefix text not null unique check (prefix ~ '^vyr_(live|test)_[A-Za-z0-9]{8}$'),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('live', 'test')),
  scopes text[] not null check (cardinality(scopes) between 1 and 10 and scopes <@ array[
    'clients:read', 'clients:write', 'appointments:read', 'tasks:read', 'tasks:write', 'leads:read', 'groups:read']::text[]),
  rate_limit_per_min int not null default 120 check (rate_limit_per_min between 10 and 600),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index api_keys_org_idx on public.api_keys (organization_id, created_at desc);
create trigger api_keys_protect before update on public.api_keys for each row
  execute function private.protect_columns('id', 'organization_id', 'prefix', 'key_hash', 'mode', 'created_by', 'created_at', 'last_used_at');

create or replace function private.api_keys_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.role() = 'authenticated' then
      if not private.org_has_feature(new.organization_id, 'integrations') then
        raise exception 'plan_feature_integrations' using errcode = '54000';
      end if;
      new.created_by := auth.uid();
    end if;
    new.revoked_at := null;
    new.last_used_at := null;
  elsif old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'key_revoked' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger api_keys_guard before insert or update on public.api_keys for each row execute function private.api_keys_guard();

create table public.api_rate_buckets (
  key_id uuid not null references public.api_keys (id) on delete cascade,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key_id, window_start)
);

create table public.api_request_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  key_id uuid references public.api_keys (id) on delete set null,
  method text not null check (method in ('GET', 'POST', 'PATCH', 'DELETE')),
  path text not null check (char_length(path) <= 200 and path !~ '\?'),
  status int not null check (status between 100 and 599),
  duration_ms int check (duration_ms >= 0),
  created_at timestamptz not null default now()
);
create index api_request_logs_org_idx on public.api_request_logs (organization_id, created_at desc);

create table public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  url text not null check (url ~ '^https://[^\s/?#@]+(/[^\s#]*)?$' and char_length(url) <= 500),
  description text check (char_length(description) <= 200),
  events text[] not null check (cardinality(events) between 1 and 20 and events <@ array[
    'client.created', 'client.updated', 'appointment.created', 'appointment.cancelled', 'task.created', 'task.completed', 'lead.created']::text[]),
  mode text not null default 'live' check (mode in ('live', 'test')),
  secret text not null check (secret ~ '^whsec_[A-Za-z0-9]{32,64}$'),
  enabled boolean not null default true,
  consecutive_failures int not null default 0,
  disabled_reason text check (disabled_reason in ('failures')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index webhook_endpoints_org_idx on public.webhook_endpoints (organization_id) where enabled;
create trigger webhook_endpoints_touch before update on public.webhook_endpoints for each row execute function private.touch_updated_at();
create trigger webhook_endpoints_protect before update on public.webhook_endpoints for each row
  execute function private.protect_columns('id', 'organization_id', 'secret', 'mode', 'created_by', 'created_at');

create or replace function private.webhook_endpoints_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and auth.role() = 'authenticated' then
    if not private.org_has_feature(new.organization_id, 'integrations') then
      raise exception 'plan_feature_integrations' using errcode = '54000';
    end if;
    if (select count(*) from public.webhook_endpoints where organization_id = new.organization_id) >= 10 then
      raise exception 'too_many_endpoints' using errcode = '54000';
    end if;
    new.created_by := auth.uid();
    new.consecutive_failures := 0;
    new.disabled_reason := null;
  end if;
  if tg_op = 'UPDATE' and auth.role() = 'authenticated' then
    -- Fehlerzähler gehört dem Systemjob; erneutes Aktivieren setzt ihn zurück
    if new.enabled and not old.enabled then new.consecutive_failures := 0; new.disabled_reason := null;
    else new.consecutive_failures := old.consecutive_failures; new.disabled_reason := case when new.enabled then null else old.disabled_reason end;
    end if;
  end if;
  return new;
end $$;
create trigger webhook_endpoints_guard before insert or update on public.webhook_endpoints for each row execute function private.webhook_endpoints_guard();

create table public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  endpoint_id uuid not null references public.webhook_endpoints (id) on delete cascade,
  event_type text not null check (char_length(event_type) <= 40),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 8000),
  status text not null default 'pending' check (status in ('pending', 'sending', 'success', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  response_status int,
  last_error text check (char_length(last_error) <= 200),
  claimed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index webhook_deliveries_queue_idx on public.webhook_deliveries (next_attempt_at) where status = 'pending';
create index webhook_deliveries_endpoint_idx on public.webhook_deliveries (endpoint_id, created_at desc);

alter table public.api_keys enable row level security;
alter table public.api_rate_buckets enable row level security;
alter table public.api_request_logs enable row level security;
alter table public.webhook_endpoints enable row level security;
alter table public.webhook_deliveries enable row level security;

create policy api_keys_manage_select on public.api_keys for select to authenticated using (private.has_permission(organization_id, 'organization.manage'));
create policy api_keys_manage_insert on public.api_keys for insert to authenticated with check (private.has_permission(organization_id, 'organization.manage'));
create policy api_keys_manage_update on public.api_keys for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
create policy api_request_logs_select on public.api_request_logs for select to authenticated using (private.has_permission(organization_id, 'organization.manage'));
create policy webhook_endpoints_select on public.webhook_endpoints for select to authenticated using (private.has_permission(organization_id, 'organization.manage'));
create policy webhook_endpoints_insert on public.webhook_endpoints for insert to authenticated with check (private.has_permission(organization_id, 'organization.manage'));
create policy webhook_endpoints_update on public.webhook_endpoints for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
create policy webhook_endpoints_delete on public.webhook_endpoints for delete to authenticated using (private.has_permission(organization_id, 'organization.manage'));
create policy webhook_deliveries_select on public.webhook_deliveries for select to authenticated using (private.has_permission(organization_id, 'organization.manage'));

-- Schlüssel-Hash wird nie an Clients ausgeliefert; Spaltenrechte statt Tabellen-Grant
revoke all on public.api_keys, public.api_rate_buckets, public.api_request_logs, public.webhook_endpoints, public.webhook_deliveries from anon, authenticated;
grant select (id, organization_id, name, prefix, mode, scopes, rate_limit_per_min, expires_at, revoked_at, last_used_at, created_by, created_at) on public.api_keys to authenticated;
grant insert on public.api_keys to authenticated;
grant update (name, revoked_at) on public.api_keys to authenticated;
grant select on public.api_request_logs to authenticated;
grant select, insert, delete on public.webhook_endpoints to authenticated;
grant update (url, description, events, enabled) on public.webhook_endpoints to authenticated;
grant select on public.webhook_deliveries to authenticated;

-- ---------------------------------------------------------------------
-- Authentifizierung + Rate-Limit (nur Serverprozess mit service_role)
-- ---------------------------------------------------------------------
create or replace function public.api_authenticate(p_hash text)
returns table (key_id uuid, organization_id uuid, mode text, scopes text[], rate_limit int, hits int, allowed boolean, reason text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare k public.api_keys; v_hits int; v_window timestamptz := date_trunc('minute', now());
begin
  select * into k from public.api_keys a where a.key_hash = p_hash;
  if k.id is null then return query select null::uuid, null::uuid, null::text, null::text[], 0, 0, false, 'invalid'; return; end if;
  if k.revoked_at is not null or (k.expires_at is not null and k.expires_at <= now()) then
    return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, 0, false, 'invalid'; return;
  end if;
  if not exists (select 1 from public.organizations o where o.id = k.organization_id and o.status = 'active')
     or not private.org_has_feature(k.organization_id, 'integrations') then
    return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, 0, false, 'plan'; return;
  end if;
  insert into public.api_rate_buckets as b (key_id, window_start, hits) values (k.id, v_window, 1)
  on conflict on constraint api_rate_buckets_pkey do update set hits = b.hits + 1
  returning b.hits into v_hits;
  if k.last_used_at is null or k.last_used_at < now() - interval '1 minute' then
    update public.api_keys set last_used_at = now() where id = k.id;
  end if;
  return query select k.id, k.organization_id, k.mode, k.scopes, k.rate_limit_per_min, v_hits, v_hits <= k.rate_limit_per_min,
    case when v_hits <= k.rate_limit_per_min then null else 'rate_limited' end;
end $$;
revoke execute on function public.api_authenticate(text) from public, anon, authenticated;
grant execute on function public.api_authenticate(text) to service_role;

-- ---------------------------------------------------------------------
-- Webhook-Ereignisse (nur unkritische Stammdaten; keine Gesundheitsdaten)
-- ---------------------------------------------------------------------
create or replace function private.emit_webhook(p_org uuid, p_event text, p_data jsonb, p_demo boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.webhook_deliveries (organization_id, endpoint_id, event_type, payload)
  select e.organization_id, e.id, p_event,
    jsonb_build_object('id', gen_random_uuid(), 'type', p_event, 'api_version', '1', 'created_at', now(), 'livemode', e.mode = 'live', 'data', p_data)
  from public.webhook_endpoints e
  where e.organization_id = p_org and e.enabled and p_event = any (e.events)
    and e.mode = case when coalesce(p_demo, false) then 'test' else 'live' end;
end $$;

create or replace function private.api_client_json(c public.clients)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'client_number', c.client_number, 'first_name', c.first_name, 'last_name', c.last_name,
    'email', c.email, 'phone', c.phone, 'status', c.status, 'tags', coalesce(to_jsonb(c.tags), '[]'::jsonb),
    'coaching_start', c.coaching_start, 'coaching_end', c.coaching_end, 'created_at', c.created_at, 'updated_at', c.updated_at);
$$;

create or replace function private.webhook_clients()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.emit_webhook(new.organization_id, 'client.created', private.api_client_json(new), new.is_demo);
  elsif (new.first_name, new.last_name, new.email, new.phone, new.status, new.tags, new.coaching_start, new.coaching_end)
        is distinct from (old.first_name, old.last_name, old.email, old.phone, old.status, old.tags, old.coaching_start, old.coaching_end) then
    perform private.emit_webhook(new.organization_id, 'client.updated', private.api_client_json(new), new.is_demo);
  end if;
  return new;
end $$;
create trigger clients_webhooks after insert or update on public.clients for each row execute function private.webhook_clients();

create or replace function private.api_appointment_json(a public.appointments)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'client_id', a.client_id, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
    'status', a.status, 'location', a.location, 'created_at', a.created_at);
$$;

create or replace function private.webhook_appointments()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_demo boolean;
begin
  select c.is_demo into v_demo from public.clients c where c.id = new.client_id;
  if tg_op = 'INSERT' then
    perform private.emit_webhook(new.organization_id, 'appointment.created', private.api_appointment_json(new), v_demo);
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    perform private.emit_webhook(new.organization_id, 'appointment.cancelled', private.api_appointment_json(new), v_demo);
  end if;
  return new;
end $$;
create trigger appointments_webhooks after insert or update on public.appointments for each row execute function private.webhook_appointments();

create or replace function private.api_task_json(t public.tasks)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'client_id', t.client_id, 'audience', t.audience, 'status', t.status,
    'priority', t.priority, 'due_at', t.due_at, 'completed_at', t.completed_at, 'created_at', t.created_at);
$$;

create or replace function private.webhook_tasks()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_demo boolean;
begin
  select c.is_demo into v_demo from public.clients c where c.id = new.client_id;
  if tg_op = 'INSERT' then
    perform private.emit_webhook(new.organization_id, 'task.created', private.api_task_json(new), v_demo);
  elsif new.status = 'done' and old.status is distinct from 'done' then
    perform private.emit_webhook(new.organization_id, 'task.completed', private.api_task_json(new), v_demo);
  end if;
  return new;
end $$;
create trigger tasks_webhooks after insert or update on public.tasks for each row execute function private.webhook_tasks();

create or replace function private.webhook_leads()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Antworten aus dem Bewerbungsformular werden nie übertragen
  perform private.emit_webhook(new.organization_id, 'lead.created', jsonb_build_object('id', new.id, 'first_name', new.first_name,
    'last_name', new.last_name, 'email', new.email, 'phone', new.phone, 'status', new.status, 'source', new.source, 'created_at', new.created_at), false);
  return new;
end $$;
create trigger leads_webhooks after insert on public.leads for each row execute function private.webhook_leads();

-- Testereignis aus der Oberfläche (nur Verwalter)
create or replace function public.send_webhook_test(p_endpoint uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare e public.webhook_endpoints; v_id uuid := gen_random_uuid();
begin
  select * into e from public.webhook_endpoints where id = p_endpoint;
  if e.id is null or not private.has_permission(e.organization_id, 'organization.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.webhook_deliveries (id, organization_id, endpoint_id, event_type, payload)
  values (v_id, e.organization_id, e.id, 'ping', jsonb_build_object('id', gen_random_uuid(), 'type', 'ping', 'api_version', '1', 'created_at', now(),
    'livemode', e.mode = 'live', 'data', jsonb_build_object('message', 'Test')));
  return v_id;
end $$;
revoke execute on function public.send_webhook_test(uuid) from public, anon;
grant execute on function public.send_webhook_test(uuid) to authenticated;

-- Zustellung: Reservieren (Systemjob) und Ergebnis melden
create or replace function public.claim_webhook_deliveries(p_limit int default 50)
returns table (id uuid, url text, secret text, event_type text, payload jsonb, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    select d.id from public.webhook_deliveries d
    join public.webhook_endpoints e on e.id = d.endpoint_id and e.enabled
    where d.status = 'pending' and d.next_attempt_at <= now()
    order by d.next_attempt_at limit least(greatest(p_limit, 1), 200)
    for update of d skip locked
  )
  update public.webhook_deliveries d set status = 'sending', attempts = d.attempts + 1, claimed_at = now()
  from c, public.webhook_endpoints e
  where d.id = c.id and e.id = d.endpoint_id
  returning d.id, e.url, e.secret, d.event_type, d.payload, d.attempts;
end $$;
revoke execute on function public.claim_webhook_deliveries(int) from public, anon, authenticated;
grant execute on function public.claim_webhook_deliveries(int) to service_role;

create or replace function public.finish_webhook_delivery(p_id uuid, p_ok boolean, p_status int, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.webhook_deliveries;
begin
  select * into d from public.webhook_deliveries where id = p_id and status = 'sending';
  if d.id is null then return; end if;
  if p_ok then
    update public.webhook_deliveries set status = 'success', response_status = p_status, last_error = null, delivered_at = now() where id = p_id;
    update public.webhook_endpoints set consecutive_failures = 0 where id = d.endpoint_id;
  else
    -- Backoff: 1 min, 5 min, 30 min, 2 h, 12 h; danach endgültig fehlgeschlagen
    update public.webhook_deliveries set
      status = case when d.attempts >= 6 then 'failed' else 'pending' end,
      next_attempt_at = now() + case d.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes' when 3 then interval '30 minutes'
        when 4 then interval '2 hours' else interval '12 hours' end,
      response_status = p_status, last_error = left(p_error, 200)
    where id = p_id;
    update public.webhook_endpoints set consecutive_failures = consecutive_failures + 1,
      enabled = case when consecutive_failures + 1 >= 25 then false else enabled end,
      disabled_reason = case when consecutive_failures + 1 >= 25 then 'failures' else disabled_reason end
    where id = d.endpoint_id;
  end if;
end $$;
revoke execute on function public.finish_webhook_delivery(uuid, boolean, int, text) from public, anon, authenticated;
grant execute on function public.finish_webhook_delivery(uuid, boolean, int, text) to service_role;

create or replace function public.purge_api_data()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_logs int; v_del int; v_buckets int;
begin
  delete from public.api_request_logs where created_at < now() - interval '30 days'; get diagnostics v_logs = row_count;
  delete from public.webhook_deliveries where created_at < now() - interval '30 days' and status in ('success', 'failed'); get diagnostics v_del = row_count;
  delete from public.api_rate_buckets where window_start < now() - interval '1 hour'; get diagnostics v_buckets = row_count;
  -- Hängengebliebene Zustellungen (Abbruch während des Sendens) erneut einreihen
  update public.webhook_deliveries set status = 'pending', next_attempt_at = now() where status = 'sending' and claimed_at < now() - interval '15 minutes';
  return jsonb_build_object('logs', v_logs, 'deliveries', v_del, 'buckets', v_buckets);
end $$;
revoke execute on function public.purge_api_data() from public, anon, authenticated;
grant execute on function public.purge_api_data() to service_role;

-- Tariflimit für über die API angelegte/aktivierte Kunden (Service-Client umgeht den Nutzer-Trigger)
create or replace function public.api_can_activate_client(p_org uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare e jsonb := private.org_entitlements(p_org); n int;
begin
  if (e ->> 'unlimitedClients')::boolean then return true; end if;
  select count(*) into n from public.clients where organization_id = p_org and status in ('invited', 'onboarding', 'active');
  return n < coalesce((e ->> 'maxActiveClients')::int, 0);
end $$;
revoke execute on function public.api_can_activate_client(uuid) from public, anon, authenticated;
grant execute on function public.api_can_activate_client(uuid) to service_role;
