-- Live-Puls von der Apple Watch während eines Trainings. Gespeichert wird nur der letzte Wert je Kunde
-- (kein Verlauf). Sehen dürfen ihn der Kunde selbst und Coaches mit Freigabe der Erholungsdaten.
-- Eingang nur über die Server-Route mit dem App-Schlüssel der Erholungsampel (Hash).
create table public.live_pulse (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  bpm int not null check (bpm between 30 and 240),
  measured_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
alter table public.live_pulse enable row level security;
create policy live_pulse_select on public.live_pulse for select to authenticated
  using (private.own_health(client_id, 'recovery') or private.has_health_share(client_id, 'recovery'));
create policy live_pulse_delete on public.live_pulse for delete to authenticated
  using (private.own_health(client_id, 'recovery'));
grant select, delete on public.live_pulse to authenticated;
grant all on public.live_pulse to service_role;

-- Wert von der Uhr. Antwort: 'ok' | 'invalid' | 'off'. p_end = Training beendet.
create or replace function public.live_pulse_ingest(p_hash text, p_bpm int, p_started timestamptz, p_end boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_org uuid;
begin
  select t.client_id, t.organization_id into v_client, v_org from public.recovery_ingest_tokens t where t.app_token_hash = p_hash;
  if v_client is null or not exists (select 1 from public.recovery_settings s where s.client_id = v_client) then return 'invalid'; end if;
  if not private.recovery_on() or not exists (select 1 from public.organizations o where o.id = v_org and o.status = 'active') then return 'off'; end if;
  if p_end then
    update public.live_pulse set ended_at = now() where client_id = v_client;
    return 'ok';
  end if;
  if p_bpm is null or p_bpm not between 30 and 240 then return 'invalid'; end if;
  insert into public.live_pulse as l (client_id, organization_id, bpm, measured_at, started_at, ended_at)
  values (v_client, v_org, p_bpm, now(), coalesce(p_started, now()), null)
  on conflict (client_id) do update set bpm = excluded.bpm, measured_at = now(),
    started_at = coalesce(excluded.started_at, l.started_at), ended_at = null;
  return 'ok';
end $$;
revoke all on function public.live_pulse_ingest(text, int, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.live_pulse_ingest(text, int, timestamptz, boolean) to service_role;

-- Beim Löschen der Erholungsdaten auch den Live-Puls entfernen
create or replace function private.live_pulse_cleanup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.live_pulse where client_id = old.client_id;
  return old;
end $$;
create trigger recovery_settings_live_pulse_cleanup after delete on public.recovery_settings
  for each row execute function private.live_pulse_cleanup();
