-- „Jetzt buchen“ auf der Coach-Website: Interessenten buchen ein Paket direkt und zahlen über das EIGENE
-- Stripe-Konto des Coaches (Stripe Connect, Direct Charge). Nach Zahlungseingang legt das System automatisch
-- Kunde, aktiven Vertrag (mit dem vor der Zahlung angezeigten Vertragstext), Zahlung und Einladung an.
-- * Buchbar nur, wenn das Paket online buchbar ist, einen Preis hat, die Website veröffentlicht ist und Preise zeigt,
--   die Organisation die Funktion „payments“ hat und das Stripe-Konto des Coaches Zahlungen annehmen kann.
-- * Anlegen und Abschließen ausschließlich serverseitig (Service-Role nach eigener Prüfung); Lesen nur für das Team.
-- * Keine Coaching- oder Gesundheitsdaten an Stripe.

-- ---------------------------------------------------------------------
-- Paket: online buchbar
-- ---------------------------------------------------------------------
alter table public.coaching_packages add column online_booking boolean not null default false;
-- Stripe verlangt mindestens 0,50 je Zahlung
alter table public.coaching_packages add constraint coaching_packages_online_booking_price
  check (not online_booking or (price_cents is not null and price_cents >= 50));

-- ---------------------------------------------------------------------
-- Stripe-Bezüge für wiederkehrende Pakete
-- ---------------------------------------------------------------------
alter table public.coaching_contracts add column stripe_subscription_id text unique check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$');
create trigger coaching_contracts_protect_stripe before update on public.coaching_contracts for each row
  execute function private.protect_columns('stripe_subscription_id');
create or replace function private.contract_stripe_insert_guard()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and new.stripe_subscription_id is not null then
    raise exception 'contract_protected' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger coaching_contracts_stripe_insert before insert on public.coaching_contracts for each row execute function private.contract_stripe_insert_guard();

alter table public.coaching_payments add column stripe_invoice_id text unique check (stripe_invoice_id ~ '^in_[A-Za-z0-9]+$');
create trigger coaching_payments_protect_stripe before update on public.coaching_payments for each row
  execute function private.protect_columns('stripe_invoice_id');
create or replace function private.payment_stripe_insert_guard()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and new.stripe_invoice_id is not null then
    raise exception 'payment_protected' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger coaching_payments_stripe_insert before insert on public.coaching_payments for each row execute function private.payment_stripe_insert_guard();

-- ---------------------------------------------------------------------
-- Buchungen
-- ---------------------------------------------------------------------
create table public.package_bookings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  package_id uuid references public.coaching_packages (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'provisioned', 'expired', 'failed')),
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  email extensions.citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  locale text not null default 'de' check (locale in ('de', 'en', 'tr')),
  -- Snapshot des gebuchten Angebots (so wie es vor der Zahlung angezeigt wurde)
  package_name text not null check (char_length(package_name) between 1 and 120),
  billing public.billing_interval not null,
  amount_cents int not null check (amount_cents between 50 and 100000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  contract_body text not null check (char_length(contract_body) between 1 and 80000),
  contract_sha256 text not null check (contract_sha256 ~ '^[0-9a-f]{64}$'),
  -- Nachweise
  privacy_consent_at timestamptz not null,
  terms_accepted_at timestamptz not null,
  adult_confirmed boolean not null check (adult_confirmed),
  early_start_requested boolean not null default false,
  -- Nur der Browser, der die Buchung begonnen hat, sieht die Bestätigungsseite (Hash eines Cookie-Geheimnisses)
  browser_secret_hash text not null check (browser_secret_hash ~ '^[0-9a-f]{64}$'),
  stripe_checkout_session_id text unique check (stripe_checkout_session_id ~ '^cs_[A-Za-z0-9_]+$'),
  stripe_subscription_id text unique check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  client_id uuid references public.clients (id) on delete set null,
  contract_id uuid references public.coaching_contracts (id) on delete set null,
  payment_id uuid references public.coaching_payments (id) on delete set null,
  invitation_sent boolean not null default false,
  error text check (char_length(error) <= 200),
  paid_at timestamptz,
  provisioned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index package_bookings_org_idx on public.package_bookings (organization_id, created_at desc);
create index package_bookings_email_idx on public.package_bookings (organization_id, email, created_at desc);
create index package_bookings_pending_idx on public.package_bookings (created_at) where status = 'pending';
create trigger package_bookings_touch before update on public.package_bookings for each row execute function private.touch_updated_at();

alter table public.package_bookings enable row level security;
-- Nur lesen (Team mit Zahlungs- oder Vertragsrecht); geschrieben wird ausschließlich serverseitig
create policy package_bookings_read on public.package_bookings for select to authenticated using (
  private.has_permission(organization_id, 'payments.view') or private.has_permission(organization_id, 'contracts.manage')
);
grant select on public.package_bookings to authenticated;

-- ---------------------------------------------------------------------
-- Öffentliche Website: Pakete mit „buchbar“-Kennzeichen
-- ---------------------------------------------------------------------
create or replace function private.org_accepts_online_bookings(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.org_has_feature(p_org, 'payments')
     and exists (select 1 from public.payment_accounts a where a.organization_id = p_org and a.charges_enabled);
$$;

create or replace function public.public_coach_site(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'slug', o.slug, 'name', o.name, 'accent_color', o.accent_color, 'logo_path', o.logo_path,
    'legal_name', o.legal_name, 'city', o.city, 'currency', o.currency, 'timezone', o.timezone,
    'headline', s.headline, 'about', s.about, 'qualifications', to_jsonb(s.qualifications), 'focus_areas', to_jsonb(s.focus_areas),
    'languages', to_jsonb(s.languages), 'formats', to_jsonb(s.formats), 'location_text', s.location_text, 'photo_path', s.photo_path,
    'show_prices', s.show_prices, 'show_contact', s.show_contact,
    'seo_title', s.seo_title, 'seo_description', s.seo_description, 'noindex', s.noindex,
    'imprint', s.imprint, 'privacy', s.privacy,
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'description', k.description, 'billing', k.billing,
        'price_cents', case when s.show_prices then k.price_cents end, 'currency', k.currency, 'duration_months', k.duration_months,
        'bookable', s.show_prices and k.online_booking and k.price_cents is not null and bk.ok)
        order by array_position(s.package_ids, k.id))
      from public.coaching_packages k
      cross join lateral (select private.org_accepts_online_bookings(o.id) as ok) bk
      where k.id = any (s.package_ids) and k.organization_id = o.id and k.is_active and k.archived_at is null), '[]'::jsonb),
    'forms', case when s.show_application then coalesce((select jsonb_agg(jsonb_build_object('slug', f.slug, 'title', f.title, 'booking', f.booking_type_id is not null) order by f.created_at)
      from public.lead_forms f where f.organization_id = o.id and f.is_active), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.organizations o join public.coach_sites s on s.organization_id = o.id
  where o.slug = p_slug and o.status = 'active' and s.published;
$$;
grant execute on function public.public_coach_site(text) to anon, authenticated;

-- Buchbares Paket einer veröffentlichten Website (für die Buchungsseite; nur Service-Role)
create or replace function public.bookable_package(p_slug text, p_package uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org public.organizations; v_site public.coach_sites; v_pkg public.coaching_packages;
begin
  select o.* into v_org from public.organizations o where o.slug = p_slug and o.status = 'active';
  if v_org.id is null then return null; end if;
  select s.* into v_site from public.coach_sites s where s.organization_id = v_org.id and s.published and s.show_prices;
  if v_site.organization_id is null then return null; end if;
  select k.* into v_pkg from public.coaching_packages k
   where k.id = p_package and k.organization_id = v_org.id and k.is_active and k.archived_at is null and k.online_booking
     and k.price_cents is not null and k.id = any (v_site.package_ids);
  if v_pkg.id is null or not private.org_accepts_online_bookings(v_org.id) then return null; end if;
  return jsonb_build_object(
    'organization_id', v_org.id, 'org_name', v_org.name, 'legal_name', v_org.legal_name, 'address_line1', v_org.address_line1,
    'postal_code', v_org.postal_code, 'city', v_org.city, 'country', v_org.country, 'locale', v_org.locale, 'timezone', v_org.timezone,
    'stripe_account_id', (select a.stripe_account_id from public.payment_accounts a where a.organization_id = v_org.id),
    'platform_fee_bps', (select greatest(0, least(2000, coalesce((s.value #>> '{}')::numeric, 0)))::int from public.system_settings s where s.key = 'payments.platform_fee_bps'),
    'package', jsonb_build_object('id', v_pkg.id, 'name', v_pkg.name, 'description', v_pkg.description, 'billing', v_pkg.billing,
      'price_cents', v_pkg.price_cents, 'currency', v_pkg.currency, 'duration_months', v_pkg.duration_months, 'min_term_months', v_pkg.min_term_months,
      'notice_days', v_pkg.notice_days, 'auto_renew', v_pkg.auto_renew, 'renewal_months', v_pkg.renewal_months, 'services', to_jsonb(v_pkg.services),
      'max_clients', v_pkg.max_clients, 'template_body', (select t.body from public.contract_templates t where t.id = v_pkg.template_id and t.archived_at is null))
  );
end $$;
revoke execute on function public.bookable_package(text, uuid) from public, anon, authenticated;
grant execute on function public.bookable_package(text, uuid) to service_role;

-- ---------------------------------------------------------------------
-- Buchung beginnen (nur Service-Role, nach Validierung im Server)
-- ---------------------------------------------------------------------
create or replace function public.start_package_booking(
  p_slug text, p_package uuid, p_first_name text, p_last_name text, p_email text, p_phone text, p_locale text,
  p_privacy boolean, p_terms boolean, p_adult boolean, p_early_start boolean, p_contract_body text, p_secret_hash text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_org uuid; v_pkg jsonb; v_id uuid := gen_random_uuid(); v_email text := lower(btrim(coalesce(p_email, ''))); e jsonb; n int;
begin
  v := public.bookable_package(p_slug, p_package);
  if v is null then raise exception 'not_bookable' using errcode = 'P0002'; end if;
  v_org := (v ->> 'organization_id')::uuid;
  v_pkg := v -> 'package';
  if not (coalesce(p_privacy, false) and coalesce(p_terms, false) and coalesce(p_adult, false)) then raise exception 'consent_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 80 or char_length(coalesce(p_last_name, '')) > 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if p_secret_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_secret' using errcode = '22023'; end if;
  -- Missbrauchsschutz
  if (select count(*) from public.package_bookings b where b.organization_id = v_org and b.email = v_email and b.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.package_bookings b where b.organization_id = v_org and b.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  -- Bereits betreut und mit Konto verbunden: kein zweites Online-Paket über die Website (Coach regelt Wechsel direkt)
  if exists (select 1 from public.coaching_contracts c join public.clients cl on cl.id = c.client_id
             where cl.organization_id = v_org and cl.email = v_email and cl.archived_at is null and c.status in ('pending', 'active')
               and c.package_id = p_package) then
    raise exception 'already_booked' using errcode = '23505';
  end if;
  -- Kapazität des Pakets und Kundenlimit des Tarifs (sonst würde nach der Zahlung kein Platz frei sein)
  if (v_pkg ->> 'max_clients') is not null and (select count(*) from public.coaching_contracts c where c.package_id = p_package
      and c.status in ('pending', 'active', 'cancelled')) >= (v_pkg ->> 'max_clients')::int then
    raise exception 'package_full' using errcode = '23514';
  end if;
  e := private.org_entitlements(v_org);
  if not coalesce((e ->> 'unlimitedClients')::boolean, false)
     and not exists (select 1 from public.clients c where c.organization_id = v_org and c.email = v_email and c.archived_at is null and c.status in ('invited', 'onboarding', 'active')) then
    select count(*) into n from public.clients where organization_id = v_org and status in ('invited', 'onboarding', 'active');
    if n >= coalesce((e ->> 'maxActiveClients')::int, 0) then raise exception 'package_full' using errcode = '23514'; end if;
  end if;
  if p_contract_body is null or char_length(btrim(p_contract_body)) = 0 or char_length(p_contract_body) > 80000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  -- Alte, nie bezahlte Buchungen nach 30 Tagen entfernen (Datensparsamkeit)
  delete from public.package_bookings b where b.organization_id = v_org and b.status in ('pending', 'expired', 'failed') and b.created_at < now() - interval '30 days';
  insert into public.package_bookings (id, organization_id, package_id, first_name, last_name, email, phone, locale, package_name, billing, amount_cents, currency,
    contract_body, contract_sha256, privacy_consent_at, terms_accepted_at, adult_confirmed, early_start_requested, browser_secret_hash)
  values (v_id, v_org, p_package, btrim(p_first_name), btrim(coalesce(p_last_name, '')), v_email, nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
    case when p_locale in ('de', 'en', 'tr') then p_locale else 'de' end,
    v_pkg ->> 'name', (v_pkg ->> 'billing')::public.billing_interval, (v_pkg ->> 'price_cents')::int, v_pkg ->> 'currency',
    p_contract_body, encode(extensions.digest(p_contract_body, 'sha256'), 'hex'), now(), now(), true, coalesce(p_early_start, false), p_secret_hash);
  return v_id;
end $$;
revoke execute on function public.start_package_booking(text, uuid, text, text, text, text, text, boolean, boolean, boolean, boolean, text, text) from public, anon, authenticated;
grant execute on function public.start_package_booking(text, uuid, text, text, text, text, text, boolean, boolean, boolean, boolean, text, text) to service_role;

-- ---------------------------------------------------------------------
-- Buchung nach bestätigter Zahlung abschließen (idempotent; nur Service-Role)
-- Legt Kunde (oder nutzt vorhandenen), aktiven Vertrag, bezahlte Zahlung und Einladung an.
-- ---------------------------------------------------------------------
create or replace function public.provision_package_booking(
  p_booking uuid, p_session text, p_amount_cents int, p_invite_hash text,
  p_subscription text default null, p_payment_intent text default null, p_invoice text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.package_bookings; k public.coaching_packages; c public.clients; v_contract uuid := gen_random_uuid(); v_payment uuid := gen_random_uuid();
  v_today date; v_lead uuid; v_invite boolean := false; v_member record; v_name text;
begin
  select * into b from public.package_bookings where id = p_booking for update;
  if b.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if b.status = 'provisioned' then
    return jsonb_build_object('client_id', b.client_id, 'contract_id', b.contract_id, 'already', true, 'invite', false);
  end if;
  if b.stripe_checkout_session_id is distinct from p_session then raise exception 'session_mismatch' using errcode = '22023'; end if;
  if p_amount_cents is distinct from b.amount_cents then raise exception 'amount_mismatch' using errcode = '22023'; end if;
  if p_invite_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_invite' using errcode = '22023'; end if;
  select * into k from public.coaching_packages where id = b.package_id;
  v_today := private.org_today(b.organization_id);
  v_name := btrim(b.first_name || ' ' || b.last_name);

  -- Kunde: vorhandenen (gleiche E-Mail, nicht archiviert) verwenden, sonst neu anlegen
  select * into c from public.clients where organization_id = b.organization_id and email = b.email and archived_at is null for update;
  if c.id is null then
    insert into public.clients (organization_id, status, first_name, last_name, email, phone, package_id, coaching_start)
    values (b.organization_id, 'invited', b.first_name, b.last_name, b.email, b.phone, b.package_id, v_today)
    returning * into c;
  else
    update public.clients set package_id = coalesce(b.package_id, package_id), coaching_start = coalesce(coaching_start, v_today), coaching_end = null,
      status = case when user_id is null then 'invited'::public.client_status
                    when status in ('active', 'onboarding') then status else 'active'::public.client_status end
    where id = c.id returning * into c;
  end if;

  -- Offenen Interessenten mit derselben E-Mail als gewonnen markieren
  select l.id into v_lead from public.leads l where l.organization_id = b.organization_id and l.email = b.email and l.status <> 'won'
    order by l.created_at desc limit 1;
  if v_lead is not null then
    update public.leads set status = 'won', converted_client_id = c.id, package_id = coalesce(b.package_id, package_id), status_changed_at = now() where id = v_lead;
    insert into public.lead_activities (organization_id, lead_id, kind, body) values (b.organization_id, v_lead, 'system', 'package_booked');
  end if;

  -- Aktiver Vertrag mit dem vor der Zahlung angezeigten und akzeptierten Text
  insert into public.coaching_contracts (id, organization_id, client_id, package_id, template_id, lead_id, status, title, billing, price_cents, currency,
    start_date, end_date, min_term_end, notice_days, trial_days, auto_renew, renewal_months, services, body, body_sha256, sent_at, accepted_at, stripe_subscription_id)
  values (v_contract, b.organization_id, c.id, b.package_id, k.template_id, v_lead, 'active', b.package_name, b.billing, b.amount_cents, b.currency,
    v_today,
    -- wie termEnd() in der App: letzter Tag der Laufzeit (Beginn + Monate − 1 Tag)
    case when k.duration_months is not null then (v_today + make_interval(months => k.duration_months) - interval '1 day')::date end,
    case when coalesce(k.min_term_months, 0) > 0 then (v_today + make_interval(months => k.min_term_months) - interval '1 day')::date end,
    coalesce(k.notice_days, 30), 0, coalesce(k.auto_renew, false) and k.renewal_months is not null and k.duration_months is not null,
    case when coalesce(k.auto_renew, false) and k.duration_months is not null then k.renewal_months end,
    coalesce(k.services, '{}'), b.contract_body, b.contract_sha256, b.created_at, now(), p_subscription);
  insert into public.contract_events (organization_id, contract_id, kind, details)
  values (b.organization_id, v_contract, 'accepted', jsonb_build_object('online_booking', true, 'booking_id', b.id, 'early_start_requested', b.early_start_requested,
    'terms_accepted_at', b.terms_accepted_at));
  update public.clients set coaching_end = (select end_date from public.coaching_contracts where id = v_contract) where id = c.id;

  -- Bezahlte Zahlung (erste Zahlung; Folgezahlungen von Abos übernimmt der Webhook)
  insert into public.coaching_payments (id, organization_id, client_id, contract_id, description, amount_cents, currency, due_date, service_period_start,
    status, method, paid_at, stripe_checkout_session_id, stripe_payment_intent_id, stripe_invoice_id)
  values (v_payment, b.organization_id, c.id, v_contract, left(b.package_name, 200), b.amount_cents, b.currency, v_today, v_today,
    'paid', 'stripe', now(), p_session, p_payment_intent, p_invoice);

  -- Einladung (Konto anlegen bzw. mit vorhandenem Konto verbinden)
  if c.user_id is null then
    update public.invitations set revoked_at = now() where client_id = c.id and accepted_at is null and revoked_at is null;
    insert into public.invitations (organization_id, email, role, client_id, token_hash, expires_at)
    values (b.organization_id, b.email, 'client', c.id, p_invite_hash, now() + interval '14 days');
    v_invite := true;
  end if;

  update public.package_bookings set status = 'provisioned', paid_at = coalesce(paid_at, now()), provisioned_at = now(), client_id = c.id,
    contract_id = v_contract, payment_id = v_payment, stripe_subscription_id = coalesce(p_subscription, stripe_subscription_id), invitation_sent = v_invite, error = null
  where id = b.id;

  -- Team informieren (Inhaber und Rollen mit Zahlungsverwaltung)
  for v_member in
    select distinct m.user_id from public.organization_members m
    where m.organization_id = b.organization_id and m.status = 'active'
      and (m.role = 'owner' or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'payments.manage'))
  loop
    perform private.notify(v_member.user_id, b.organization_id, 'payment', 'coach.package_booked', jsonb_build_object('name', v_name, 'package', b.package_name),
      '/app/kunden/' || c.id::text, 'package-booking:' || b.id::text);
  end loop;
  perform private.write_audit(b.organization_id, 'package.booked_online', 'package_booking', b.id::text, jsonb_build_object('contract_id', v_contract));

  return jsonb_build_object('client_id', c.id, 'contract_id', v_contract, 'payment_id', v_payment, 'already', false, 'invite', v_invite,
    'has_account', c.user_id is not null);
end $$;
revoke execute on function public.provision_package_booking(uuid, text, int, text, text, text, text) from public, anon, authenticated;
grant execute on function public.provision_package_booking(uuid, text, int, text, text, text, text) to service_role;

-- Fehlgeschlagene Abo-Zahlung eines online gebuchten Vertrags: Team informieren (nur Service-Role, aus dem Webhook)
create or replace function public.notify_payment_failed(p_contract uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts; v_name text; v_member record;
begin
  select * into v from public.coaching_contracts where id = p_contract;
  if v.id is null then return; end if;
  select btrim(first_name || ' ' || last_name) into v_name from public.clients where id = v.client_id;
  for v_member in
    select distinct m.user_id from public.organization_members m
    where m.organization_id = v.organization_id and m.status = 'active'
      and (m.role = 'owner' or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'payments.manage'))
  loop
    perform private.notify(v_member.user_id, v.organization_id, 'payment', 'coach.payment_failed', jsonb_build_object('name', v_name),
      '/app/kunden/' || v.client_id::text, 'payment-failed:' || v.id::text || ':' || to_char(now(), 'YYYY-MM-DD'));
  end loop;
end $$;
revoke execute on function public.notify_payment_failed(uuid) from public, anon, authenticated;
grant execute on function public.notify_payment_failed(uuid) to service_role;
