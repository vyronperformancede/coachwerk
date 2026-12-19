-- Knöpfe in den iPhone-Widgets (Wasser +250 ml, Gewohnheit abhaken) ohne die App zu öffnen.
-- Je Kunde ein persönlicher Widget-Schlüssel (nur der SHA-256-Hash wird gespeichert). Die App legt ihn beim
-- Öffnen an und speichert ihn im Schlüsselbund des iPhones; Eingang nur über die Server-Route /api/widget-aktion.
create table public.widget_tokens (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.widget_tokens enable row level security;
-- Kein direkter Zugriff für Nutzer: nur über die Funktionen unten
grant all on public.widget_tokens to service_role;

-- Schlüssel des angemeldeten Kunden setzen (ersetzt einen alten)
create or replace function public.set_widget_token(p_client uuid, p_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  select c.organization_id into v_org from public.clients c where c.id = p_client and c.user_id = auth.uid();
  if v_org is null then return false; end if;
  insert into public.widget_tokens (client_id, organization_id, token_hash) values (p_client, v_org, p_hash)
  on conflict (client_id) do update set token_hash = excluded.token_hash, organization_id = excluded.organization_id, created_at = now();
  return true;
end $$;
revoke all on function public.set_widget_token(uuid, text) from public, anon;
grant execute on function public.set_widget_token(uuid, text) to authenticated;

-- Schlüssel des angemeldeten Nutzers löschen (Abmelden auf dem iPhone)
create or replace function public.revoke_widget_tokens()
returns void language sql security definer set search_path = '' as $$
  delete from public.widget_tokens w using public.clients c where c.id = w.client_id and c.user_id = auth.uid();
$$;
revoke all on function public.revoke_widget_tokens() from public, anon;
grant execute on function public.revoke_widget_tokens() to authenticated;

-- Aktion aus dem Widget. p_kind 'water' (p_ml 50..2000 addieren) oder 'habit' (p_habit, p_done).
-- p_date = heute in der Zeitzone der Organisation (setzt die Server-Route). Antwort: 'ok' | 'invalid' | 'off'.
create or replace function public.widget_action(p_hash text, p_kind text, p_date date, p_ml int, p_habit uuid, p_done boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client uuid; v_org uuid; v_kind text; v_target numeric;
begin
  select w.client_id, w.organization_id into v_client, v_org from public.widget_tokens w where w.token_hash = p_hash;
  if v_client is null then return 'invalid'; end if;
  if not exists (select 1 from public.organizations o where o.id = v_org and o.status = 'active')
     or not exists (select 1 from public.clients c where c.id = v_client and c.status in ('active', 'onboarding', 'paused')) then return 'off'; end if;
  if p_date is null or p_date not between current_date - 1 and current_date + 1 then return 'invalid'; end if;
  if p_kind = 'water' then
    if p_ml is null or p_ml not between 50 and 2000 then return 'invalid'; end if;
    insert into public.water_logs as w (client_id, organization_id, log_date, ml, updated_at)
    values (v_client, v_org, p_date, p_ml, now())
    on conflict (client_id, log_date) do update set ml = least(20000, w.ml + excluded.ml), updated_at = now();
    return 'ok';
  elsif p_kind = 'habit' then
    select h.kind, h.target_value into v_kind, v_target from public.habits h
      where h.id = p_habit and h.client_id = v_client and h.paused_at is null and h.archived_at is null;
    if v_kind is null then return 'invalid'; end if;
    if coalesce(p_done, false) then
      insert into public.habit_logs as l (habit_id, log_date, organization_id, client_id, value, updated_at)
      values (p_habit, p_date, v_org, v_client, case when v_kind = 'count' then greatest(coalesce(v_target, 1), 1) else 1 end, now())
      on conflict (habit_id, log_date) do update set value = excluded.value, updated_at = now();
    else
      delete from public.habit_logs where habit_id = p_habit and log_date = p_date;
    end if;
    return 'ok';
  end if;
  return 'invalid';
end $$;
revoke all on function public.widget_action(text, text, date, int, uuid, boolean) from public, anon, authenticated;
grant execute on function public.widget_action(text, text, date, int, uuid, boolean) to service_role;
