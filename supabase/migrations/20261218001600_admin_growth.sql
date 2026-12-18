-- Wachstumswerkzeuge für den Plattformbetreiber (Paket 6b):
-- * Gezielte Banner je Zielgruppe (Coach, Klient, Selbst-Tracker) und Tarif
-- * Wunschliste: Nutzer schlagen Funktionen vor und stimmen ab, der Admin gibt frei und setzt den Status
-- * Rückgewinnung: Liste gekündigter Konten mit Grund, Rückgewinnungs-Mail (höchstens alle 90 Tage)
-- * Partner-Bereich: Gutscheine einem Partner zuordnen, Provision, Abrechnung je Monat, Auszahlungen
-- * A/B-Tests der Startseiten-Überschrift (ohne Cookie, zählt nur Aufrufe und Klicks)
-- Demo-Organisationen sind in allen Auswertungen ausgenommen.

-- ---------------------------------------------------------------------
-- Gezielte Banner
-- ---------------------------------------------------------------------
create table public.system_banners (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  tone text not null default 'info' check (tone in ('info', 'warning', 'success')),
  audiences text[] not null check (cardinality(audiences) between 1 and 3 and audiences <@ array['coach', 'client', 'self']),
  -- Leer = alle Tarife
  plans text[] not null default '{}' check (cardinality(plans) <= 20),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
alter table public.system_banners enable row level security;
revoke all on public.system_banners from anon, authenticated;
grant select, insert, update, delete on public.system_banners to authenticated;
create policy system_banners_admin on public.system_banners for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

-- Aktive Banner für die angemeldete Person in einer Organisation (Zielgruppe und Tarif ermittelt die Datenbank)
create or replace function public.my_banners(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_audience text;
  v_plan text;
begin
  if auth.uid() is null or p_org is null then return '[]'::jsonb; end if;
  if private.is_org_staff(p_org) then v_audience := 'coach';
  elsif private.is_org_member(p_org) then
    v_audience := case when (select o.kind from public.organizations o where o.id = p_org) = 'personal' then 'self' else 'client' end;
  else return '[]'::jsonb;
  end if;
  select p.key into v_plan from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.organization_id = p_org;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'message', b.message, 'tone', b.tone) order by b.created_at desc)
    from public.system_banners b
    where v_audience = any (b.audiences)
      and (cardinality(b.plans) = 0 or v_plan = any (b.plans))
      and b.starts_at <= now() and (b.ends_at is null or b.ends_at > now())
  ), '[]'::jsonb);
end $$;
revoke all on function public.my_banners(uuid) from public, anon;
grant execute on function public.my_banners(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Wunschliste
-- ---------------------------------------------------------------------
create table public.feature_wishes (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete set null,
  audience text not null check (audience in ('coach', 'user')),
  title text not null check (char_length(btrim(title)) between 5 and 120),
  body text check (char_length(body) <= 1000),
  status text not null default 'new' check (status in ('new', 'open', 'planned', 'done', 'declined')),
  -- Für andere sichtbar erst nach Freigabe (Status ungleich „neu“ und „abgelehnt“)
  admin_note text check (char_length(admin_note) <= 500),
  votes int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feature_wishes_list_idx on public.feature_wishes (audience, status, votes desc);
create trigger feature_wishes_touch before update on public.feature_wishes for each row execute function private.touch_updated_at();
alter table public.feature_wishes enable row level security;
revoke all on public.feature_wishes from anon, authenticated;
grant select, insert, update, delete on public.feature_wishes to authenticated;
create policy feature_wishes_read on public.feature_wishes for select to authenticated
  using (user_id = auth.uid() or status in ('open', 'planned', 'done') or private.is_super_admin());
create policy feature_wishes_insert on public.feature_wishes for insert to authenticated
  with check (user_id = auth.uid() and status = 'new' and votes = 0 and admin_note is null);
create policy feature_wishes_admin_update on public.feature_wishes for update to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());
create policy feature_wishes_delete on public.feature_wishes for delete to authenticated
  using (private.is_super_admin() or (user_id = auth.uid() and status = 'new'));

-- Admin ändert nie Titel/Text/Stimmen über die Tabelle (nur Status und Notiz); Stimmen pflegt der Trigger
create or replace function private.guard_feature_wish()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.role()) = 'service_role' or current_setting('cw.wish_votes', true) = 'on' then return new; end if;
  new.title := old.title; new.body := old.body; new.votes := old.votes; new.user_id := old.user_id; new.audience := old.audience;
  return new;
end $$;
create trigger feature_wishes_guard before update on public.feature_wishes for each row execute function private.guard_feature_wish();

-- Höchstens 5 neue Wünsche pro Person und Tag
create or replace function private.limit_feature_wishes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.feature_wishes w where w.user_id = new.user_id and w.created_at > now() - interval '1 day') >= 5 then
    raise exception 'wish_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger feature_wishes_limit before insert on public.feature_wishes for each row execute function private.limit_feature_wishes();

create table public.feature_wish_votes (
  wish_id uuid not null references public.feature_wishes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wish_id, user_id)
);
alter table public.feature_wish_votes enable row level security;
revoke all on public.feature_wish_votes from anon, authenticated;
grant select on public.feature_wish_votes to authenticated;
create policy feature_wish_votes_own on public.feature_wish_votes for select to authenticated using (user_id = auth.uid());

-- Stimme setzen oder zurücknehmen (nur für sichtbare Wünsche); gibt den neuen Zustand zurück
create or replace function public.toggle_wish_vote(p_wish uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_on boolean;
  v_votes int;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from public.feature_wishes w where w.id = p_wish and (w.status in ('open', 'planned') or w.user_id = v_uid)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform set_config('cw.wish_votes', 'on', true);
  if exists (select 1 from public.feature_wish_votes where wish_id = p_wish and user_id = v_uid) then
    delete from public.feature_wish_votes where wish_id = p_wish and user_id = v_uid;
    update public.feature_wishes set votes = greatest(0, votes - 1) where id = p_wish returning votes into v_votes;
    v_on := false;
  else
    insert into public.feature_wish_votes (wish_id, user_id) values (p_wish, v_uid);
    update public.feature_wishes set votes = votes + 1 where id = p_wish returning votes into v_votes;
    v_on := true;
  end if;
  perform set_config('cw.wish_votes', 'off', true);
  return jsonb_build_object('voted', v_on, 'votes', v_votes);
end $$;
revoke all on function public.toggle_wish_vote(uuid) from public, anon;
grant execute on function public.toggle_wish_vote(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Rückgewinnung gekündigter Konten
-- ---------------------------------------------------------------------
create table public.winback_mails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  promo_code_id uuid references public.promo_codes (id) on delete set null,
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index winback_mails_org_idx on public.winback_mails (organization_id, created_at desc);
alter table public.winback_mails enable row level security;
revoke all on public.winback_mails from anon, authenticated;
grant select on public.winback_mails to authenticated;
create policy winback_mails_admin_read on public.winback_mails for select to authenticated using (private.is_super_admin());

create or replace function public.admin_winback_list(p_days int default 180)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 7 and 730 then raise exception 'invalid_days' using errcode = '22023'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x."canceledAt" desc)
    from (
      select o.id, o.name, o.kind, p.name as plan, coalesce(s.canceled_at, s.updated_at) as "canceledAt",
        pr.full_name as "ownerName", u.email as "ownerEmail",
        (select c.reason from public.subscription_cancellations c where c.organization_id = o.id order by c.created_at desc limit 1) as reason,
        (select max(w.created_at) from public.winback_mails w where w.organization_id = o.id) as "lastWinbackAt",
        exists (select 1 from public.billing_invoices i where i.organization_id = o.id and i.status = 'paid' and i.amount_paid > 0) as "wasPaying"
      from public.subscriptions s
      join public.organizations o on o.id = s.organization_id and not o.is_demo and o.status = 'active'
      left join public.subscription_plans p on p.id = s.plan_id
      left join public.profiles pr on pr.id = o.created_by
      left join auth.users u on u.id = o.created_by
      where s.status = 'canceled' and not s.manual_grant
        and coalesce(s.canceled_at, s.updated_at) > now() - make_interval(days => p_days)
      limit 300
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_winback_list(int) from public, anon;
grant execute on function public.admin_winback_list(int) to authenticated;

-- Rückgewinnungs-Mail an den Inhaber einreihen (höchstens alle 90 Tage je Organisation). p_bodies: {"de": "...", "en": "...", "tr": "..."}
create or replace function public.admin_queue_winback(p_org uuid, p_bodies jsonb, p_promo uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_locale text;
  v_body text;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select o.created_by into v_owner from public.organizations o
    join public.subscriptions s on s.organization_id = o.id and s.status = 'canceled'
    where o.id = p_org and not o.is_demo and o.status = 'active';
  if v_owner is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.winback_mails w where w.organization_id = p_org and w.created_at > now() - interval '90 days') then
    raise exception 'winback_recent' using errcode = 'P0001';
  end if;
  if p_promo is not null and not exists (select 1 from public.promo_codes c where c.id = p_promo and c.active) then
    raise exception 'invalid_promo' using errcode = '22023';
  end if;
  select coalesce(pr.locale, 'de') into v_locale from public.profiles pr where pr.id = v_owner;
  v_locale := case when v_locale in ('de', 'en', 'tr') then v_locale else 'de' end;
  v_body := coalesce(p_bodies ->> v_locale, p_bodies ->> 'de');
  if v_body is null or char_length(v_body) not between 1 and 4000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  insert into public.email_outbox (organization_id, to_user_id, locale, subject_key, body)
  values (p_org, v_owner, v_locale, 'emails.winback.subject', v_body);
  insert into public.winback_mails (organization_id, promo_code_id, sent_by) values (p_org, p_promo, auth.uid());
end $$;
revoke all on function public.admin_queue_winback(uuid, jsonb, uuid) from public, anon;
grant execute on function public.admin_queue_winback(uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Partner-Bereich
-- ---------------------------------------------------------------------
alter table public.promo_codes
  add column partner_user_id uuid references auth.users (id) on delete set null,
  add column commission_pct numeric(5, 2) check (commission_pct is null or commission_pct between 0 and 50);
create index promo_codes_partner_idx on public.promo_codes (partner_user_id) where partner_user_id is not null;

create table public.partner_payouts (
  id uuid primary key default gen_random_uuid(),
  partner_user_id uuid not null references auth.users (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount_cents int not null check (amount_cents between 0 and 10000000),
  note text check (char_length(note) <= 200),
  paid_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  unique (partner_user_id, month)
);
alter table public.partner_payouts enable row level security;
revoke all on public.partner_payouts from anon, authenticated;
grant select on public.partner_payouts to authenticated;
create policy partner_payouts_read on public.partner_payouts for select to authenticated
  using (partner_user_id = auth.uid() or private.is_super_admin());

-- Umsatz und Provision je Partner und Monat (bezahlte Rechnungen eingelöster Konten ab Einlösung)
create or replace function private.partner_months(p_partner uuid)
returns table (month text, revenue_cents bigint, commission_cents bigint)
language sql stable security definer set search_path = '' as $$
  select to_char(i.created_at at time zone 'Europe/Berlin', 'YYYY-MM'), sum(i.amount_paid)::bigint,
    round(sum(i.amount_paid * coalesce(c.commission_pct, 0) / 100.0))::bigint
  from public.promo_codes c
  join public.promo_code_redemptions r on r.promo_code_id = c.id
  join public.organizations o on o.id = r.organization_id and not o.is_demo
  join public.billing_invoices i on i.organization_id = r.organization_id and i.status = 'paid' and i.amount_paid > 0
    and i.created_at >= r.created_at - interval '1 hour'
  where c.partner_user_id = p_partner
  group by 1
$$;

-- Übersicht für den angemeldeten Partner: nur Zahlen, keine Kundendaten
create or replace function public.affiliate_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from public.promo_codes c where c.partner_user_id = v_uid) then return null; end if;
  return jsonb_build_object(
    'codes', (select coalesce(jsonb_agg(jsonb_build_object(
        'code', c.code, 'active', c.active, 'commissionPct', c.commission_pct, 'percentOff', c.percent_off, 'amountOffCents', c.amount_off_cents,
        'redemptions', (select count(*) from public.promo_code_redemptions r where r.promo_code_id = c.id),
        'paying', (select count(*) from public.promo_code_redemptions r join public.subscriptions s on s.stripe_subscription_id = r.stripe_subscription_id
                   where r.promo_code_id = c.id and s.status = 'active' and not s.manual_grant)
      ) order by c.created_at desc), '[]'::jsonb) from public.promo_codes c where c.partner_user_id = v_uid),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', m.month, 'revenueCents', m.revenue_cents, 'commissionCents', m.commission_cents) order by m.month desc), '[]'::jsonb)
      from private.partner_months(v_uid) m),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('month', p.month, 'amountCents', p.amount_cents, 'paidAt', p.paid_at) order by p.month desc), '[]'::jsonb)
      from public.partner_payouts p where p.partner_user_id = v_uid)
  );
end $$;
revoke all on function public.affiliate_overview() from public, anon;
grant execute on function public.affiliate_overview() to authenticated;

-- Admin: alle Partner mit Summen und offenem Betrag
create or replace function public.admin_partner_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x."openCents" desc)
    from (
      select p.uid as "userId", pr.full_name as name, u.email,
        (select string_agg(c.code, ', ' order by c.code) from public.promo_codes c where c.partner_user_id = p.uid) as codes,
        coalesce((select sum(m.commission_cents) from private.partner_months(p.uid) m), 0) as "earnedCents",
        coalesce((select sum(po.amount_cents) from public.partner_payouts po where po.partner_user_id = p.uid), 0) as "paidCents",
        coalesce((select sum(m.commission_cents) from private.partner_months(p.uid) m
                  where m.month < to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM')
                    and not exists (select 1 from public.partner_payouts po where po.partner_user_id = p.uid and po.month = m.month)), 0) as "openCents",
        (select jsonb_agg(jsonb_build_object('month', m.month, 'commissionCents', m.commission_cents,
            'paid', exists (select 1 from public.partner_payouts po where po.partner_user_id = p.uid and po.month = m.month)) order by m.month desc)
          from private.partner_months(p.uid) m) as months
      from (select distinct partner_user_id uid from public.promo_codes where partner_user_id is not null) p
      left join public.profiles pr on pr.id = p.uid
      left join auth.users u on u.id = p.uid
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_partner_overview() from public, anon;
grant execute on function public.admin_partner_overview() to authenticated;

-- Admin: Gutschein einem Partner zuordnen (per E-Mail) oder lösen (p_email null)
create or replace function public.admin_set_code_partner(p_code uuid, p_email text, p_pct numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_email is null or btrim(p_email) = '' then
    update public.promo_codes set partner_user_id = null, commission_pct = null where id = p_code;
    return;
  end if;
  if p_pct is null or p_pct < 0 or p_pct > 50 then raise exception 'invalid_pct' using errcode = '22023'; end if;
  select id into v_uid from auth.users where lower(email) = lower(btrim(p_email));
  if v_uid is null then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  update public.promo_codes set partner_user_id = v_uid, commission_pct = p_pct where id = p_code;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.admin_set_code_partner(uuid, text, numeric) from public, anon;
grant execute on function public.admin_set_code_partner(uuid, text, numeric) to authenticated;

-- Admin: Auszahlung eines abgeschlossenen Monats vermerken (Betrag = Provision des Monats)
create or replace function public.admin_record_partner_payout(p_partner uuid, p_month text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_amount int;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_month >= to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM') then
    raise exception 'invalid_month' using errcode = '22023';
  end if;
  select m.commission_cents into v_amount from private.partner_months(p_partner) m where m.month = p_month;
  if v_amount is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.partner_payouts (partner_user_id, month, amount_cents, created_by) values (p_partner, p_month, v_amount, auth.uid())
  on conflict (partner_user_id, month) do nothing;
  return v_amount;
end $$;
revoke all on function public.admin_record_partner_payout(uuid, text) from public, anon;
grant execute on function public.admin_record_partner_payout(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- A/B-Tests der Startseiten-Überschrift
-- ---------------------------------------------------------------------
create table public.ab_experiments (
  key text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Variante B: {"de": {"title": "...", "subtitle": "..."}, "en": {...}, "tr": {...}}; A = heutiger Text
  variant_b jsonb not null check (jsonb_typeof(variant_b) = 'object'),
  active boolean not null default false,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
-- Höchstens ein aktiver Test gleichzeitig
create unique index ab_experiments_one_active on public.ab_experiments ((true)) where active;
alter table public.ab_experiments enable row level security;
revoke all on public.ab_experiments from anon, authenticated;
grant select, insert, update, delete on public.ab_experiments to authenticated;
create policy ab_experiments_admin on public.ab_experiments for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

create table public.ab_stats (
  experiment_key text not null references public.ab_experiments (key) on delete cascade,
  variant text not null check (variant in ('a', 'b')),
  day date not null,
  views int not null default 0,
  clicks int not null default 0,
  primary key (experiment_key, variant, day)
);
alter table public.ab_stats enable row level security;
revoke all on public.ab_stats from anon, authenticated;
grant select on public.ab_stats to authenticated;
create policy ab_stats_admin_read on public.ab_stats for select to authenticated using (private.is_super_admin());

-- Aktiver Test (öffentlich lesbar, ohne interne Daten)
create or replace function public.active_ab_experiment()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('key', e.key, 'variantB', e.variant_b) from public.ab_experiments e where e.active limit 1
$$;
revoke all on function public.active_ab_experiment() from public;
grant execute on function public.active_ab_experiment() to anon, authenticated;

-- Aufruf oder Klick zählen (nur für den aktiven Test); keine Personen- oder Gerätedaten
create or replace function public.ab_track(p_key text, p_variant text, p_event text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_variant not in ('a', 'b') or p_event not in ('view', 'click') then return; end if;
  if not exists (select 1 from public.ab_experiments e where e.key = p_key and e.active) then return; end if;
  insert into public.ab_stats (experiment_key, variant, day, views, clicks)
  values (p_key, p_variant, (now() at time zone 'Europe/Berlin')::date, (p_event = 'view')::int, (p_event = 'click')::int)
  on conflict (experiment_key, variant, day) do update
    set views = public.ab_stats.views + excluded.views, clicks = public.ab_stats.clicks + excluded.clicks;
end $$;
revoke all on function public.ab_track(text, text, text) from public;
grant execute on function public.ab_track(text, text, text) to anon, authenticated;

-- Ist die angemeldete Person Partner (für den Menüpunkt)?
create or replace function public.is_affiliate()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.promo_codes c where c.partner_user_id = auth.uid())
$$;
revoke all on function public.is_affiliate() from public, anon;
grant execute on function public.is_affiliate() to authenticated;
