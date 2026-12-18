-- R4: Monats-Newsletter mit den Neuerungen (Abmeldung ohne Login) und Geräte-Wechsel per QR-Code.

-- ── Newsletter ──────────────────────────────────────────────────────────────────────────────
-- Einstellung je Nutzer; Zeile entsteht beim ersten Versand oder beim Umschalten.
-- Token nur für den Abmeldelink (keine Anmeldung damit möglich); Coaches sehen die Tabelle nicht.
create table public.newsletter_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  opt_out boolean not null default false,
  token uuid not null default gen_random_uuid() unique,
  updated_at timestamptz not null default now()
);
alter table public.newsletter_settings enable row level security;
revoke all on public.newsletter_settings from anon, authenticated;

-- Versandprotokoll je Monat (verhindert Doppelversand, Grundlage für die Admin-Übersicht)
create table public.newsletter_issues (
  month date primary key check (extract(day from month) = 1),
  queued_at timestamptz not null default now(),
  recipients int not null default 0,
  releases int not null default 0
);
alter table public.newsletter_issues enable row level security;
revoke all on public.newsletter_issues from anon, authenticated;
grant select on public.newsletter_issues to authenticated;
create policy newsletter_issues_admin_read on public.newsletter_issues for select to authenticated using (private.is_super_admin());

-- Empfänger: Coaches (Team in Coach-Organisationen) und Selbst-Tracker, keine Kunden eines Coaches,
-- keine Demo-Organisationen, keine gesperrten Konten, nur bestätigte Adressen, nicht abgemeldet.
-- p_include_demo: Einstellungskarte auch in Demo-Konten zeigen (verschickt wird dorthin nie).
create or replace function private.newsletter_audience(p_user uuid, p_include_demo boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id and o.status = 'active' and (p_include_demo or not o.is_demo)
    where m.user_id = p_user and m.status = 'active'
      and ((o.kind = 'coach' and m.role not in ('client', 'prospect'))
        or (o.kind = 'personal' and m.role = 'client' and o.created_by = p_user))
  );
$$;
revoke all on function private.newsletter_audience(uuid, boolean) from public, anon;
grant execute on function private.newsletter_audience(uuid, boolean) to authenticated, service_role;

create or replace function public.my_newsletter()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'eligible', private.newsletter_audience((select auth.uid()), true),
    'optOut', coalesce((select s.opt_out from public.newsletter_settings s where s.user_id = (select auth.uid())), false));
$$;
revoke all on function public.my_newsletter() from public, anon;
grant execute on function public.my_newsletter() to authenticated;

create or replace function public.set_my_newsletter(p_opt_out boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.newsletter_settings (user_id, opt_out) values (auth.uid(), coalesce(p_opt_out, false))
  on conflict (user_id) do update set opt_out = excluded.opt_out, updated_at = now();
end $$;
revoke all on function public.set_my_newsletter(boolean) from public, anon;
grant execute on function public.set_my_newsletter(boolean) to authenticated;

-- Abmeldung per Link aus der Mail (ohne Login). Liefert true, wenn der Link gültig war.
create or replace function public.newsletter_unsubscribe(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_found boolean;
begin
  update public.newsletter_settings set opt_out = true, updated_at = now() where token = p_token;
  get diagnostics v_found = row_count;
  return v_found;
end $$;
revoke all on function public.newsletter_unsubscribe(uuid) from public;
grant execute on function public.newsletter_unsubscribe(uuid) to anon, authenticated;

-- Wieder anmelden über denselben Link (Klick auf „Doch weiter erhalten“)
create or replace function public.newsletter_resubscribe(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_found boolean;
begin
  update public.newsletter_settings set opt_out = false, updated_at = now() where token = p_token;
  get diagnostics v_found = row_count;
  return v_found;
end $$;
revoke all on function public.newsletter_resubscribe(uuid) from public;
grant execute on function public.newsletter_resubscribe(uuid) to anon, authenticated;

-- Job (Service-Rolle): Monat einmalig beanspruchen und Empfänger samt Abmelde-Token liefern.
-- Liefert null, wenn der Monat schon versendet wurde.
create or replace function public.claim_newsletter_issue(p_month date, p_releases int)
returns table (user_id uuid, locale text, token uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  insert into public.newsletter_issues (month, releases) values (p_month, greatest(p_releases, 0))
  on conflict (month) do nothing;
  if not found then return; end if;
  if p_releases <= 0 then return; end if;
  -- Einstellungszeile für alle Empfänger anlegen (Token für den Abmeldelink)
  insert into public.newsletter_settings (user_id)
  select u.id from auth.users u
  where u.email_confirmed_at is not null and u.email not like '%.invalid' and private.newsletter_audience(u.id)
  on conflict (user_id) do nothing;
  return query
    select u.id, case when p.locale in ('de', 'en', 'tr') then p.locale else 'de' end, s.token
    from auth.users u
    join public.profiles p on p.id = u.id and p.account_locked_at is null
    join public.newsletter_settings s on s.user_id = u.id and not s.opt_out
    where u.email_confirmed_at is not null and u.email not like '%.invalid' and u.banned_until is null
      and private.newsletter_audience(u.id);
end $$;
revoke all on function public.claim_newsletter_issue(date, int) from public, anon, authenticated;
grant execute on function public.claim_newsletter_issue(date, int) to service_role;

create or replace function public.admin_newsletter_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'audience', (select count(*) from auth.users u where u.email_confirmed_at is not null and u.email not like '%.invalid' and private.newsletter_audience(u.id)),
    'optedOut', (select count(*) from public.newsletter_settings s where s.opt_out and private.newsletter_audience(s.user_id)));
end $$;
revoke all on function public.admin_newsletter_stats() from public, anon;
grant execute on function public.admin_newsletter_stats() to authenticated;

-- ── Geräte-Wechsel per QR-Code ──────────────────────────────────────────────────────────────
-- Das neue Gerät zeigt einen QR-Code (Code + geheimes Gegenstück im eigenen httpOnly-Cookie).
-- Ein angemeldetes Gerät scannt ihn und bestätigt; erst dann kann das neue Gerät die Anmeldung
-- einmalig abholen. Gültig 3 Minuten. Keine Policies: Zugriff nur über die Funktionen unten.
create table public.device_login_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  agent text not null default '' check (char_length(agent) <= 80),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied', 'consumed')),
  user_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 minutes',
  approved_at timestamptz,
  consumed_at timestamptz
);
create index device_login_requests_expiry_idx on public.device_login_requests (expires_at);
alter table public.device_login_requests enable row level security;
revoke all on public.device_login_requests from anon, authenticated;

-- Angemeldetes Gerät: Anfrage ansehen (Gerätebeschreibung, Zeit) vor der Bestätigung
create or replace function public.device_login_peek(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null else (
    select jsonb_build_object('agent', r.agent, 'createdAt', r.created_at,
      'state', case when r.status <> 'pending' then r.status when r.expires_at < now() then 'expired' else 'pending' end)
    from public.device_login_requests r where r.code = upper(btrim(p_code))) end;
$$;
revoke all on function public.device_login_peek(text) from public, anon;
grant execute on function public.device_login_peek(text) to authenticated;

create or replace function public.device_login_decide(p_code text, p_approve boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.account_locked_at is not null) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.device_login_requests r
    set status = case when p_approve then 'approved' else 'denied' end,
        user_id = case when p_approve then auth.uid() end, approved_at = now()
    where r.code = upper(btrim(p_code)) and r.status = 'pending' and r.expires_at > now()
    returning r.id into v_id;
  if v_id is null then return 'expired'; end if;
  return case when p_approve then 'approved' else 'denied' end;
end $$;
revoke all on function public.device_login_decide(text, boolean) from public, anon;
grant execute on function public.device_login_decide(text, boolean) to authenticated;

-- Neues Gerät (Server, Service-Rolle): Anfrage anlegen. Abgelaufene Anfragen werden dabei aufgeräumt.
create or replace function public.device_login_start(p_code text, p_secret_hash text, p_agent text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  delete from public.device_login_requests where expires_at < now() - interval '1 hour';
  insert into public.device_login_requests (id, code, secret_hash, agent)
  values (v_id, p_code, p_secret_hash, left(coalesce(p_agent, ''), 80));
  return v_id;
end $$;
revoke all on function public.device_login_start(text, text, text) from public, anon, authenticated;
grant execute on function public.device_login_start(text, text, text) to service_role;

-- Neues Gerät (Server, Service-Rolle): Status abfragen; bei Freigabe genau einmal einlösen.
create or replace function public.device_login_claim(p_id uuid, p_secret_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.device_login_requests;
begin
  select * into r from public.device_login_requests where id = p_id and secret_hash = p_secret_hash for update;
  if r.id is null then return jsonb_build_object('state', 'missing'); end if;
  if r.status = 'pending' and r.expires_at < now() then return jsonb_build_object('state', 'expired'); end if;
  if r.status <> 'approved' then return jsonb_build_object('state', r.status); end if;
  if r.approved_at < now() - interval '3 minutes' then return jsonb_build_object('state', 'expired'); end if;
  update public.device_login_requests set status = 'consumed', consumed_at = now() where id = r.id;
  return jsonb_build_object('state', 'approved', 'userId', r.user_id,
    'email', (select u.email::text from auth.users u where u.id = r.user_id));
end $$;
revoke all on function public.device_login_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.device_login_claim(uuid, text) to service_role;
