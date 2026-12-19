-- Apple Health in der iPhone-App (Version 1.1): Schritte, Gewicht und Workouts automatisch übernehmen.
-- Die App liest die Werte auf dem Gerät und schickt sie über die RPC `health_import` (nur die eigene Kundenakte).
-- Quelle 'health' bei Messwerten (je Tag und Messwert eine Zeile), Workouts per HealthKit-UUID ohne Dubletten.

alter table public.body_measurements drop constraint if exists body_measurements_source_check;
alter table public.body_measurements add constraint body_measurements_source_check
  check (source in ('manual', 'checkin', 'import', 'health'));
create unique index body_measurements_health_uidx on public.body_measurements (client_id, metric_key, measured_on) where source = 'health';

-- Eigene Health-Werte darf der Kunde wieder löschen (z. B. nach dem Trennen von Apple Health)
create policy body_measurements_delete_health on public.body_measurements for delete to authenticated using (
  source = 'health' and private.is_own_client(client_id)
);

alter table public.activities drop constraint if exists activities_source_check;
alter table public.activities add constraint activities_source_check check (source in ('manual', 'gpx', 'health'));
alter table public.activities add column external_id text check (char_length(external_id) between 1 and 80);
create unique index activities_external_uidx on public.activities (client_id, external_id) where external_id is not null;

/**
 * Übernimmt Werte aus Apple Health in die eigene Kundenakte.
 * p_measurements: [{ "metric": "weight" | "steps", "day": "JJJJ-MM-TT", "value": number }] (max. 400)
 * p_workouts:     [{ "id": text, "type": activity_type, "label": text?, "day": "JJJJ-MM-TT", "minutes": number,
 *                    "km": number?, "hr": number? }] (max. 200)
 * Nur die letzten 60 Tage, nichts in der Zukunft. Gibt die Anzahl übernommener Zeilen zurück.
 */
create or replace function public.health_import(p_client uuid, p_measurements jsonb default '[]', p_workouts jsonb default '[]')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_uid uuid := (select auth.uid());
  v_min date := (now() at time zone 'Europe/Berlin')::date - 60;
  v_max date := (now() at time zone 'Europe/Berlin')::date + 1;
  v_m int := 0;
  v_w int := 0;
  r jsonb;
  v_day date;
  v_val numeric;
  v_type text;
begin
  if v_uid is null or not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_measurements, '[]')) <> 'array' or jsonb_typeof(coalesce(p_workouts, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_measurements, '[]')) > 400 or jsonb_array_length(coalesce(p_workouts, '[]')) > 200 then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select organization_id into v_org from public.clients where id = p_client;

  for r in select * from jsonb_array_elements(coalesce(p_measurements, '[]')) loop
    begin
      v_day := (r->>'day')::date;
      v_val := (r->>'value')::numeric;
    exception when others then continue;
    end;
    continue when v_day is null or v_day < v_min or v_day > v_max or v_val is null;
    continue when not ((r->>'metric' = 'weight' and v_val between 20 and 400) or (r->>'metric' = 'steps' and v_val between 0 and 200000));
    insert into public.body_measurements (id, organization_id, client_id, metric_key, measured_on, value, source, created_by)
    values (gen_random_uuid(), v_org, p_client, r->>'metric', v_day, round(v_val, case when r->>'metric' = 'steps' then 0 else 2 end), 'health', v_uid)
    on conflict (client_id, metric_key, measured_on) where source = 'health'
    do update set value = excluded.value;
    v_m := v_m + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_workouts, '[]')) loop
    begin
      v_day := (r->>'day')::date;
      v_val := (r->>'minutes')::numeric;
    exception when others then continue;
    end;
    continue when v_day is null or v_day < v_min or v_day > v_max or v_val is null or v_val <= 0 or v_val > 1440
      or coalesce(char_length(r->>'id'), 0) not between 1 and 80;
    v_type := r->>'type';
    if v_type is null or v_type not in ('running', 'cycling', 'elliptical', 'treadmill', 'stairmaster', 'walking', 'rowing', 'swimming', 'other') then
      v_type := 'other';
    end if;
    insert into public.activities (id, organization_id, client_id, activity_type, custom_type, status, performed_on, duration_min,
                                   distance_km, avg_heart_rate, external_id, source, created_by)
    values (gen_random_uuid(), v_org, p_client, v_type,
            case when v_type = 'other' then left(nullif(r->>'label', ''), 60) end, 'completed', v_day, round(v_val, 1),
            case when (r->>'km') ~ '^[0-9]+(\.[0-9]+)?$' and (r->>'km')::numeric between 0 and 1000 then round((r->>'km')::numeric, 2) end,
            case when (r->>'hr') ~ '^[0-9]+(\.[0-9]+)?$' and (r->>'hr')::numeric between 30 and 250 then round((r->>'hr')::numeric)::smallint end,
            r->>'id', 'health', v_uid)
    on conflict (client_id, external_id) where external_id is not null do nothing;
    if found then v_w := v_w + 1; end if;
  end loop;

  return jsonb_build_object('measurements', v_m, 'workouts', v_w);
end $$;
revoke all on function public.health_import(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.health_import(uuid, jsonb, jsonb) to authenticated;

-- Zweiter Schlüssel für die iPhone-App (Hintergrund-Abgleich der Erholungswerte), unabhängig vom Kurzbefehl.
-- Beide Schlüssel liegen nur als SHA-256-Hash vor; Widerruf des einen lässt den anderen bestehen.
alter table public.recovery_ingest_tokens alter column token_hash drop not null;
alter table public.recovery_ingest_tokens add column app_token_hash text unique check (app_token_hash ~ '^[0-9a-f]{64}$');
alter table public.recovery_ingest_tokens add constraint recovery_ingest_tokens_any check (token_hash is not null or app_token_hash is not null);

create or replace function public.revoke_recovery_token(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.recovery_ingest_tokens where client_id = p_client and app_token_hash is null;
  update public.recovery_ingest_tokens set token_hash = null where client_id = p_client;
end $$;

create or replace function public.recovery_token_status(p_client uuid)
returns table (created_at timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.created_at, t.last_used_at from public.recovery_ingest_tokens t
  where t.client_id = p_client and t.token_hash is not null and private.is_own_client(p_client);
$$;

create or replace function public.set_recovery_app_token(p_client uuid, p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.own_health(p_client, 'recovery') or not exists (select 1 from public.recovery_settings where client_id = p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.recovery_ingest_tokens (client_id, organization_id, app_token_hash)
  values (p_client, (select organization_id from public.clients where id = p_client), p_hash)
  on conflict (client_id) do update set app_token_hash = excluded.app_token_hash;
end $$;

create or replace function public.revoke_recovery_app_token(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.recovery_ingest_tokens where client_id = p_client and token_hash is null;
  update public.recovery_ingest_tokens set app_token_hash = null where client_id = p_client;
end $$;

revoke all on function public.set_recovery_app_token(uuid, text), public.revoke_recovery_app_token(uuid) from public, anon;
grant execute on function public.set_recovery_app_token(uuid, text), public.revoke_recovery_app_token(uuid) to authenticated;

create or replace function public.recovery_ingest(p_hash text, p_day date, p_sleep int, p_rhr int, p_hrv int)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_org uuid; v_today date; v_day date;
begin
  select t.client_id, t.organization_id into v_client, v_org from public.recovery_ingest_tokens t
  where t.token_hash = p_hash or t.app_token_hash = p_hash;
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
