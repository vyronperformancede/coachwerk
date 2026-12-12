-- Gutscheincodes für Aktionen (Instagram, Influencer) – 12.12.2026.
--
-- * Super-Admins legen Codes im Admin-Bereich an. Coupon und Promotion-Code entstehen in Stripe (Testmodus auf der
--   Vorschau, Live-Modus in Produktion); hier liegt eine Kopie der Konditionen plus Kampagnenname für die Auswertung.
-- * Einlösung per Link (?code=…, /g/<code>), Eingabefeld auf der Abo-Seite oder – falls freigeschaltet – im Codefeld
--   der Stripe-Bezahlseite. Stripe prüft Gültigkeit, Höchstzahl und „nur Neukunden“ verbindlich.
-- * Einlösungen schreibt der Stripe-Webhook (checkout.session.completed) in promo_code_redemptions.
-- * Kombination mit dem Empfehlungsprogramm: erlaubt (Empfehlung = längere Testphase, Gutschein = Rabatt beim Abschluss).
--   Die Gutschrift für Werbende setzt weiterhin eine bezahlte Rechnung > 0 € voraus (referral_due_rewards).
--
-- Plattformweite Tabellen (kein Mandantenschlüssel): RLS aktiv, keine Policies, keine Grants. Zugriff nur über die
-- RPCs unten (Super-Admin mit 2FA) bzw. den Webhook/Server (service_role).

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9-]{2,29}$'),
  -- Interner Kampagnenname (z. B. „Instagram Launch“); wird nie an Stripe oder Kunden übertragen
  campaign text not null check (char_length(btrim(campaign)) between 1 and 80),
  audience text not null check (audience in ('all', 'coach', 'self')),
  percent_off numeric(5, 2) check (percent_off is null or (percent_off > 0 and percent_off <= 100)),
  amount_off_cents int check (amount_off_cents is null or amount_off_cents > 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  duration text not null check (duration in ('once', 'repeating', 'forever')),
  duration_months int check (duration_months is null or duration_months between 1 and 36),
  max_redemptions int check (max_redemptions is null or max_redemptions > 0),
  expires_at timestamptz,
  first_time_only boolean not null default true,
  livemode boolean not null,
  stripe_coupon_id text not null check (char_length(stripe_coupon_id) between 1 and 100),
  stripe_promotion_code_id text not null unique check (stripe_promotion_code_id ~ '^promo_[A-Za-z0-9]+$'),
  active boolean not null default true,
  deactivated_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((percent_off is null) <> (amount_off_cents is null)),
  check ((duration = 'repeating') = (duration_months is not null))
);
-- Stripe verlangt eindeutige aktive Codes je Konto; je Modus (Test/Live) höchstens ein aktiver Code gleichen Namens
create unique index promo_codes_active_code_idx on public.promo_codes (code, livemode) where active;
create trigger promo_codes_touch before update on public.promo_codes for each row execute function private.touch_updated_at();

create table public.promo_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_code_id uuid not null references public.promo_codes (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  stripe_checkout_session_id text not null unique check (stripe_checkout_session_id ~ '^cs_[A-Za-z0-9_]+$'),
  stripe_subscription_id text check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  amount_discount_cents int not null default 0 check (amount_discount_cents >= 0),
  created_at timestamptz not null default now()
);
create index promo_code_redemptions_code_idx on public.promo_code_redemptions (promo_code_id, created_at desc);
create index promo_code_redemptions_org_idx on public.promo_code_redemptions (organization_id);

alter table public.promo_codes enable row level security;
alter table public.promo_code_redemptions enable row level security;
revoke all on public.promo_codes, public.promo_code_redemptions from anon, authenticated;

-- ---------------------------------------------------------------------
-- Öffentlich: Konditionen eines gültigen Codes (für Hinweisleiste und Abo-Seite). Ohne Kampagnenname und Zahlen.
-- ---------------------------------------------------------------------
create or replace function public.promo_code_preview(p_code text, p_livemode boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', c.code, 'audience', c.audience, 'percentOff', c.percent_off, 'amountOffCents', c.amount_off_cents,
    'currency', c.currency, 'duration', c.duration, 'durationMonths', c.duration_months, 'expiresAt', c.expires_at,
    'firstTimeOnly', c.first_time_only)
  from public.promo_codes c
  where c.code = upper(btrim(coalesce(p_code, ''))) and c.livemode = coalesce(p_livemode, false) and c.active
    and (c.expires_at is null or c.expires_at > now())
    and (c.max_redemptions is null or (select count(*) from public.promo_code_redemptions r where r.promo_code_id = c.id) < c.max_redemptions)
  limit 1;
$$;
revoke all on function public.promo_code_preview(text, boolean) from public;
grant execute on function public.promo_code_preview(text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Super-Admin: anlegen, (de)aktivieren, Auswertung
-- ---------------------------------------------------------------------
create or replace function public.admin_create_promo_code(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.promo_codes (id, code, campaign, audience, percent_off, amount_off_cents, currency, duration, duration_months,
    max_redemptions, expires_at, first_time_only, livemode, stripe_coupon_id, stripe_promotion_code_id, created_by)
  values (v_id, upper(btrim(p ->> 'code')), btrim(p ->> 'campaign'), p ->> 'audience', (p ->> 'percent_off')::numeric,
    (p ->> 'amount_off_cents')::int, coalesce(p ->> 'currency', 'EUR'), p ->> 'duration', (p ->> 'duration_months')::int,
    (p ->> 'max_redemptions')::int, (p ->> 'expires_at')::timestamptz, coalesce((p ->> 'first_time_only')::boolean, true),
    (p ->> 'livemode')::boolean, p ->> 'stripe_coupon_id', p ->> 'stripe_promotion_code_id', (select auth.uid()));
  perform private.write_audit(null, 'promo_code.created', 'promo_code', v_id::text);
  return v_id;
end $$;
revoke all on function public.admin_create_promo_code(jsonb) from public, anon;
grant execute on function public.admin_create_promo_code(jsonb) to authenticated;

-- Liefert die Stripe-ID, damit der Server den Promotion-Code dort ebenfalls umschalten kann
create or replace function public.admin_set_promo_code_active(p_id uuid, p_active boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare v_promo text;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.promo_codes set active = p_active, deactivated_at = case when p_active then null else now() end
  where id = p_id returning stripe_promotion_code_id into v_promo;
  if v_promo is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform private.write_audit(null, case when p_active then 'promo_code.activated' else 'promo_code.deactivated' end, 'promo_code', p_id::text);
  return v_promo;
end $$;
revoke all on function public.admin_set_promo_code_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_promo_code_active(uuid, boolean) to authenticated;

-- Auswertung je Code: Einlösungen, laufende Abos, Umsatz (bezahlte Rechnungen ab Einlösung), gewährter Rabatt im Checkout.
-- Keine Namen oder Organisationen.
create or replace function public.admin_promo_code_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
      select c.id, c.code, c.campaign, c.audience, c.percent_off as "percentOff", c.amount_off_cents as "amountOffCents", c.currency,
        c.duration, c.duration_months as "durationMonths", c.max_redemptions as "maxRedemptions", c.expires_at as "expiresAt",
        c.first_time_only as "firstTimeOnly", c.livemode, c.active, c.created_at,
        (select count(*) from public.promo_code_redemptions r where r.promo_code_id = c.id) as redemptions,
        (select count(*) from public.promo_code_redemptions r
           join public.subscriptions s on s.stripe_subscription_id = r.stripe_subscription_id
          where r.promo_code_id = c.id and s.status in ('active', 'trialing', 'past_due')) as "activeSubscriptions",
        (select coalesce(sum(i.amount_paid), 0) from public.promo_code_redemptions r
           join public.billing_invoices i on i.organization_id = r.organization_id
            and i.status = 'paid' and i.created_at >= r.created_at - interval '1 hour'
          where r.promo_code_id = c.id) as "revenueCents",
        (select coalesce(sum(r.amount_discount_cents), 0) from public.promo_code_redemptions r where r.promo_code_id = c.id) as "firstDiscountCents"
      from public.promo_codes c
      limit 500
    ) x
  ), '[]'::jsonb);
end $$;
revoke all on function public.admin_promo_code_stats() from public, anon;
grant execute on function public.admin_promo_code_stats() to authenticated;
