-- Kunden binden: tägliche Ein-Tipp-Abfrage (Stimmung, Energie, Schlaf je 1–5).
-- Freiwillig; Kunde schreibt nur eigene Werte für heute/gestern, sichtbar wie Gewohnheiten (Kunde, zuständiger Coach,
-- Team mit progress.view). Keine Push-/E-Mail-Inhalte, kein Teilen.

create table public.daily_checks (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  log_date date not null,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  sleep smallint check (sleep between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (client_id, log_date)
);
create index daily_checks_org_idx on public.daily_checks (organization_id, log_date);
create trigger daily_checks_touch before update on public.daily_checks for each row execute function private.touch_updated_at();
create trigger daily_checks_client_org before insert on public.daily_checks for each row execute function private.check_client_org();
create trigger daily_checks_activity after insert on public.daily_checks for each row execute function private.touch_client_activity();

alter table public.daily_checks enable row level security;
create policy daily_checks_select on public.daily_checks for select to authenticated using (private.can_view_daily(client_id));
-- Schreiben nur über set_daily_check (Datum und Wertebereich geprüft)

-- Ein Tipp: einen Wert für heute (oder gestern) setzen bzw. mit null entfernen
create or replace function public.set_daily_check(p_client uuid, p_kind text, p_value int, p_day date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_today date; v_day date;
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('mood', 'energy', 'sleep') then raise exception 'invalid_kind' using errcode = '22023'; end if;
  if p_value is not null and p_value not between 1 and 5 then raise exception 'invalid_value' using errcode = '22023'; end if;
  select organization_id into v_org from public.clients where id = p_client;
  v_today := private.org_today(v_org);
  v_day := coalesce(p_day, v_today);
  if v_day not between v_today - 1 and v_today then raise exception 'invalid_day' using errcode = '22023'; end if;
  insert into public.daily_checks (organization_id, client_id, log_date) values (v_org, p_client, v_day)
  on conflict (client_id, log_date) do nothing;
  execute format('update public.daily_checks set %I = $1 where client_id = $2 and log_date = $3', p_kind) using p_value, p_client, v_day;
  delete from public.daily_checks where client_id = p_client and log_date = v_day and mood is null and energy is null and sleep is null;
end $$;
revoke all on function public.set_daily_check(uuid, text, int, date) from public, anon;
grant execute on function public.set_daily_check(uuid, text, int, date) to authenticated;
