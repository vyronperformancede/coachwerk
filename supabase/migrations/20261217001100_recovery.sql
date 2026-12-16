-- Erholungsampel aus Wearable-Daten: Schlaf, Ruhepuls und HRV je Tag ergeben eine Ampel (grün/gelb/rot);
-- an gelben Tagen schlägt die App ein leichteres Training vor, an roten Tagen startet es automatisch leichter.
-- - Gesundheitsdaten (Art. 9 DSGVO): nur nach ausdrücklicher Einwilligung des Kunden (recovery_settings.consent_at),
--   jederzeit vollständig löschbar (delete_recovery_data). Coaches sehen Werte nur mit Freigabe je Person (health_shares).
-- - Quellen: manuelle Eingabe und Apple Health über einen Kurzbefehl (persönlicher Schlüssel, nur Hash gespeichert).
-- - Kein Tarif-Gate (wie der Formcheck); globaler Not-Aus-Schalter feature_flags 'module.recovery'.
-- - Keine Diagnose, keine medizinische Bewertung: reine Trainingssteuerung.

insert into public.feature_flags (key, description, enabled) values
  ('module.recovery', 'Erholungsampel aus Wearable-Daten (Schlaf, Ruhepuls, HRV)', true)
on conflict (key) do nothing;

create or replace function private.recovery_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'module.recovery'), false);
$$;

-- Gesundheitsmodule: Erholung hängt nur am globalen Schalter (kein Tarif-Gate)
create or replace function private.health_module_on(p_org uuid, p_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case p_module
    when 'recovery' then private.recovery_on()
    else private.org_has_feature(p_org, case p_module when 'lab' then 'lab_values' when 'cycle' then 'cycle_tracking' end)
  end;
$$;

alter table public.health_shares drop constraint health_shares_module_check;
alter table public.health_shares add constraint health_shares_module_check check (module in ('lab', 'cycle', 'recovery'));

-- Aktivierung = Einwilligung (Zeitpunkt), dazu der Schalter für die automatische Trainingsanpassung
create table public.recovery_settings (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  consent_at timestamptz not null default now(),
  adapt_training boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger recovery_settings_touch before update on public.recovery_settings for each row execute function private.touch_updated_at();
create trigger recovery_settings_protect before update on public.recovery_settings for each row execute function private.protect_columns('client_id', 'organization_id', 'consent_at', 'created_at');
create trigger recovery_settings_client_org before insert on public.recovery_settings for each row execute function private.check_client_org();

-- Ein Eintrag je Tag (Nacht vor dem Tag); Werte jeweils optional, mindestens einer gesetzt
create table public.recovery_logs (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  log_date date not null check (log_date between date '2000-01-01' and current_date + 1),
  sleep_minutes smallint check (sleep_minutes between 0 and 1080),
  resting_hr smallint check (resting_hr between 25 and 140),
  hrv_ms smallint check (hrv_ms between 5 and 300),
  source text not null default 'manual' check (source in ('manual', 'apple_health')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, log_date),
  check (sleep_minutes is not null or resting_hr is not null or hrv_ms is not null)
);
create index recovery_logs_org_idx on public.recovery_logs (organization_id, log_date);
create trigger recovery_logs_touch before update on public.recovery_logs for each row execute function private.touch_updated_at();
create trigger recovery_logs_protect before update on public.recovery_logs for each row execute function private.protect_columns('organization_id', 'client_id', 'created_at');
create trigger recovery_logs_client_org before insert on public.recovery_logs for each row execute function private.check_client_org();

create or replace function private.recovery_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.recovery_settings s where s.client_id = new.client_id) then
    raise exception 'recovery_not_enabled' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger recovery_logs_guard before insert or update on public.recovery_logs for each row execute function private.recovery_guard();

alter table public.recovery_settings enable row level security;
alter table public.recovery_logs enable row level security;
create policy recovery_settings_select on public.recovery_settings for select to authenticated
  using (private.is_own_client(client_id) or private.has_health_share(client_id, 'recovery'));
create policy recovery_settings_insert on public.recovery_settings for insert to authenticated with check (private.own_health(client_id, 'recovery'));
create policy recovery_settings_update on public.recovery_settings for update to authenticated
  using (private.own_health(client_id, 'recovery')) with check (private.own_health(client_id, 'recovery'));
create policy recovery_settings_delete on public.recovery_settings for delete to authenticated using (private.is_own_client(client_id));
create policy recovery_logs_select on public.recovery_logs for select to authenticated
  using (private.own_health(client_id, 'recovery') or private.has_health_share(client_id, 'recovery'));
create policy recovery_logs_write on public.recovery_logs for all to authenticated
  using (private.own_health(client_id, 'recovery')) with check (private.own_health(client_id, 'recovery'));

grant select, insert, update, delete on public.recovery_settings, public.recovery_logs to authenticated;
grant all on public.recovery_settings, public.recovery_logs to service_role;

-- Persönlicher Schlüssel für den Apple-Health-Kurzbefehl. Nur der SHA-256-Hash wird gespeichert;
-- die Tabelle ist für angemeldete Nutzer weder les- noch schreibbar (nur über die Funktionen unten).
create table public.recovery_ingest_tokens (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.recovery_ingest_tokens enable row level security;
revoke all on public.recovery_ingest_tokens from anon, authenticated;
grant all on public.recovery_ingest_tokens to service_role;

-- Neuen Schlüssel setzen (ersetzt einen alten) – nur der Kunde selbst mit aktivierter Erholungsampel
create or replace function public.set_recovery_token(p_client uuid, p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.own_health(p_client, 'recovery') or not exists (select 1 from public.recovery_settings where client_id = p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.recovery_ingest_tokens (client_id, organization_id, token_hash)
  values (p_client, (select organization_id from public.clients where id = p_client), p_hash)
  on conflict (client_id) do update set token_hash = excluded.token_hash, created_at = now(), last_used_at = null;
end $$;

create or replace function public.revoke_recovery_token(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.recovery_ingest_tokens where client_id = p_client;
end $$;

create or replace function public.recovery_token_status(p_client uuid)
returns table (created_at timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.created_at, t.last_used_at from public.recovery_ingest_tokens t where t.client_id = p_client and private.is_own_client(p_client);
$$;

revoke all on function public.set_recovery_token(uuid, text), public.revoke_recovery_token(uuid), public.recovery_token_status(uuid) from public, anon;
grant execute on function public.set_recovery_token(uuid, text), public.revoke_recovery_token(uuid), public.recovery_token_status(uuid) to authenticated;

-- Werte vom Kurzbefehl (Server-Route mit Service-Rolle nach Formatprüfung). Vorhandene Werte des Tages bleiben,
-- wenn ein Feld fehlt. Nur heute und die letzten 7 Tage. Antwort: 'ok' | 'invalid' | 'off' | 'day'.
create or replace function public.recovery_ingest(p_hash text, p_day date, p_sleep int, p_rhr int, p_hrv int)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_org uuid; v_today date; v_day date;
begin
  select t.client_id, t.organization_id into v_client, v_org from public.recovery_ingest_tokens t where t.token_hash = p_hash;
  if v_client is null or not exists (select 1 from public.recovery_settings s where s.client_id = v_client) then return 'invalid'; end if;
  if not private.recovery_on() or not exists (select 1 from public.organizations o where o.id = v_org and o.status = 'active') then return 'off'; end if;
  v_today := private.org_today(v_org);
  v_day := coalesce(p_day, v_today);
  if v_day not between v_today - 7 and v_today then return 'day'; end if;
  if p_sleep is null and p_rhr is null and p_hrv is null then return 'invalid'; end if;
  insert into public.recovery_logs as l (organization_id, client_id, log_date, sleep_minutes, resting_hr, hrv_ms, source)
  values (v_org, v_client, v_day, p_sleep, p_rhr, p_hrv, 'apple_health')
  on conflict (client_id, log_date) do update set
    sleep_minutes = coalesce(excluded.sleep_minutes, l.sleep_minutes),
    resting_hr = coalesce(excluded.resting_hr, l.resting_hr),
    hrv_ms = coalesce(excluded.hrv_ms, l.hrv_ms),
    source = 'apple_health';
  update public.recovery_ingest_tokens set last_used_at = now() where client_id = v_client;
  return 'ok';
end $$;
revoke all on function public.recovery_ingest(text, date, int, int, int) from public, anon, authenticated;
grant execute on function public.recovery_ingest(text, date, int, int, int) to service_role;

-- Vollständige Löschung: Werte, Schlüssel, Freigaben und Einwilligung
create or replace function public.delete_recovery_data()
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int; v_clients uuid[];
begin
  select array_agg(c.id) into v_clients from public.clients c where c.user_id = auth.uid();
  if v_clients is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.recovery_logs where client_id = any(v_clients);
  get diagnostics v_n = row_count;
  delete from public.recovery_ingest_tokens where client_id = any(v_clients);
  delete from public.health_shares where client_id = any(v_clients) and module = 'recovery';
  delete from public.recovery_settings where client_id = any(v_clients);
  return v_n;
end $$;
revoke all on function public.delete_recovery_data() from public, anon;
grant execute on function public.delete_recovery_data() to authenticated;

-- Öffentliche Seiten und Menü: Modul an/aus
create or replace function public.recovery_module_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.recovery_on();
$$;
revoke all on function public.recovery_module_enabled() from public;
grant execute on function public.recovery_module_enabled() to anon, authenticated;
