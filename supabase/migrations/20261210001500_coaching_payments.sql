-- Zahlungsebene B: Kunden bezahlen ihren Coach.
-- * Manuelle Zahlungsdokumentation (Überweisung, bar, Kartenterminal, PayPal, sonstiges) – sofort nutzbar.
-- * Rechnungen mit fortlaufender Nummer je Organisation (Snapshot, danach unveränderlich).
-- * Vorbereitung Stripe Connect: Zahlungen laufen ausschließlich über das EIGENE Stripe-Konto des Coaches
--   (Direct Charges). Das Coachwerk-Plattformkonto sammelt keine Kundengelder ein.
--   Live-Betrieb erst nach rechtlicher/steuerlicher Prüfung und ausdrücklicher Freigabe.
-- Statuswechsel nur über RPCs bzw. den Webhook (Service-Role).

create type public.payment_status as enum ('open', 'paid', 'failed', 'refunded', 'partially_refunded', 'void');
create type public.payment_method as enum ('stripe', 'bank_transfer', 'cash', 'card_terminal', 'paypal', 'other');

-- ---------------------------------------------------------------------
-- Zahlungs- und Rechnungseinstellungen je Organisation
-- ---------------------------------------------------------------------
create table public.payment_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  invoice_prefix text not null default 'RE-' check (invoice_prefix ~ '^[A-Za-z0-9._/-]{0,12}$'),
  next_invoice_number int not null default 1 check (next_invoice_number between 1 and 99999999),
  -- standard = Umsatzsteuer ausweisen, small_business = Kleinunternehmerregelung (§ 19 UStG), none = kein Ausweis
  tax_mode text not null default 'standard' check (tax_mode in ('standard', 'small_business', 'none')),
  tax_rate_bps int not null default 1900 check (tax_rate_bps between 0 and 10000),
  tax_number text check (char_length(tax_number) <= 40),
  payment_terms_days int not null default 14 check (payment_terms_days between 0 and 120),
  account_holder text check (char_length(account_holder) <= 120),
  iban text check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  bic text check (bic ~ '^[A-Z0-9]{8}([A-Z0-9]{3})?$'),
  bank_name text check (char_length(bank_name) <= 120),
  invoice_footer text check (char_length(invoice_footer) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger payment_settings_touch before update on public.payment_settings for each row execute function private.touch_updated_at();
-- Rechnungsnummern nur über issue_invoice (lückenlos, fortlaufend)
create trigger payment_settings_protect before update on public.payment_settings for each row
  execute function private.protect_columns('organization_id', 'next_invoice_number', 'created_at');

-- ---------------------------------------------------------------------
-- Stripe-Connect-Konto des Coaching-Unternehmens (nur Webhook/Server schreibt)
-- ---------------------------------------------------------------------
create table public.payment_accounts (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  stripe_account_id text not null unique check (stripe_account_id ~ '^acct_[A-Za-z0-9]+$'),
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  livemode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger payment_accounts_touch before update on public.payment_accounts for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Coaching-Zahlungen (Forderungen) inkl. Rechnung
-- ---------------------------------------------------------------------
create table public.coaching_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  contract_id uuid references public.coaching_contracts (id) on delete set null,
  description text not null check (char_length(description) between 1 and 200),
  amount_cents int not null check (amount_cents between 1 and 100000000),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  due_date date,
  service_period_start date,
  service_period_end date check (service_period_end is null or service_period_start is null or service_period_end >= service_period_start),
  status public.payment_status not null default 'open',
  method public.payment_method,
  paid_at timestamptz,
  reference text check (char_length(reference) <= 120),
  refunded_cents int not null default 0 check (refunded_cents >= 0),
  failure_count int not null default 0,
  -- Stripe (Direct Charge auf dem Konto des Coaches)
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  checkout_url text check (checkout_url ~ '^https://'),
  checkout_expires_at timestamptz,
  -- Rechnung (nach Ausstellung unveränderlich)
  invoice_number text,
  invoice_issued_at timestamptz,
  invoice jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, invoice_number),
  check (refunded_cents <= amount_cents)
);
create index coaching_payments_org_status_idx on public.coaching_payments (organization_id, status, due_date);
create index coaching_payments_client_idx on public.coaching_payments (client_id, created_at desc);
create index coaching_payments_contract_idx on public.coaching_payments (contract_id) where contract_id is not null;
create trigger coaching_payments_touch before update on public.coaching_payments for each row execute function private.touch_updated_at();
create trigger coaching_payments_protect before update on public.coaching_payments for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'status', 'method', 'paid_at', 'refunded_cents', 'failure_count',
    'stripe_checkout_session_id', 'stripe_payment_intent_id', 'checkout_url', 'checkout_expires_at', 'invoice_number', 'invoice_issued_at', 'invoice',
    'created_by', 'created_at');

-- Konsistenz: Organisation/Kunde/Vertrag passen zusammen; Funktion im Tarif enthalten; Inhalte nach Rechnung/Zahlung gesperrt
create or replace function private.coaching_payment_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select organization_id from public.clients where id = new.client_id) is distinct from new.organization_id then
      raise exception 'client_org_mismatch' using errcode = '23514';
    end if;
    if coalesce(auth.role(), '') in ('authenticated', 'anon') then
      if not private.org_has_feature(new.organization_id, 'payments') then
        raise exception 'plan_feature_payments' using errcode = '54000';
      end if;
      -- Neue Forderungen immer offen und ohne Stripe-/Rechnungsdaten
      if new.status <> 'open' or new.method is not null or new.paid_at is not null or new.refunded_cents <> 0
         or new.stripe_checkout_session_id is not null or new.stripe_payment_intent_id is not null or new.checkout_url is not null
         or new.invoice_number is not null or new.invoice is not null then
        raise exception 'payment_protected' using errcode = '42501';
      end if;
      new.created_by := auth.uid();
    end if;
  end if;
  if new.contract_id is not null and not exists (
    select 1 from public.coaching_contracts c where c.id = new.contract_id and c.client_id = new.client_id
  ) then
    raise exception 'contract_mismatch' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and coalesce(auth.role(), '') in ('authenticated', 'anon')
     and (old.status <> 'open' or old.invoice_number is not null or old.stripe_checkout_session_id is not null)
     and (new.description, new.amount_cents, new.currency, new.service_period_start, new.service_period_end, new.contract_id)
         is distinct from (old.description, old.amount_cents, old.currency, old.service_period_start, old.service_period_end, old.contract_id) then
    raise exception 'payment_locked' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger coaching_payments_consistency before insert or update on public.coaching_payments for each row execute function private.coaching_payment_consistency();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.payment_settings enable row level security;
alter table public.payment_accounts enable row level security;
alter table public.coaching_payments enable row level security;

-- Bankverbindung/Rechnungsangaben: Team mit Zahlungsrecht und eigene Kunden (für Überweisungen)
create policy payment_settings_read on public.payment_settings for select to authenticated using (
  private.has_permission(organization_id, 'payments.view')
  or exists (select 1 from public.clients c where c.organization_id = payment_settings.organization_id and c.user_id = (select auth.uid()))
);
create policy payment_settings_insert on public.payment_settings for insert to authenticated with check (private.has_permission(organization_id, 'payments.manage'));
create policy payment_settings_update on public.payment_settings for update to authenticated
  using (private.has_permission(organization_id, 'payments.manage')) with check (private.has_permission(organization_id, 'payments.manage'));

create policy payment_accounts_read on public.payment_accounts for select to authenticated using (private.has_permission(organization_id, 'payments.view'));

create policy coaching_payments_read on public.coaching_payments for select to authenticated using (
  private.can_staff_client_perm(client_id, 'payments.view') or private.can_staff_client_perm(client_id, 'payments.manage') or private.is_own_client(client_id)
);
create policy coaching_payments_insert on public.coaching_payments for insert to authenticated
  with check (private.can_staff_client_perm(client_id, 'payments.manage'));
create policy coaching_payments_update on public.coaching_payments for update to authenticated
  using (private.can_staff_client_perm(client_id, 'payments.manage')) with check (private.can_staff_client_perm(client_id, 'payments.manage'));
-- Löschen nur offener Forderungen ohne Rechnung und ohne Zahlungslink
create policy coaching_payments_delete on public.coaching_payments for delete to authenticated using (
  private.can_staff_client_perm(client_id, 'payments.manage') and status = 'open' and invoice_number is null and stripe_checkout_session_id is null
);

grant select, insert, update on public.payment_settings to authenticated;
grant select on public.payment_accounts to authenticated;
grant select, insert, update, delete on public.coaching_payments to authenticated;

-- ---------------------------------------------------------------------
-- RPCs (Statuswechsel)
-- ---------------------------------------------------------------------
create or replace function private.load_payment_for_manager(p_payment uuid)
returns public.coaching_payments language plpgsql stable security definer set search_path = '' as $$
declare v public.coaching_payments;
begin
  select * into v from public.coaching_payments where id = p_payment;
  if v.id is null or not private.can_staff_client_perm(v.client_id, 'payments.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return v;
end $$;

-- Manuelle Zahlung erfassen (Stripe-Zahlungen bestätigt ausschließlich der Webhook)
create or replace function public.record_payment(p_payment uuid, p_method public.payment_method, p_paid_at timestamptz default null, p_reference text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.status not in ('open', 'failed') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if p_method = 'stripe' then raise exception 'stripe_via_webhook' using errcode = '22023'; end if;
  if p_paid_at is not null and (p_paid_at > now() + interval '1 day' or p_paid_at < now() - interval '3 years') then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if char_length(p_reference) > 120 then raise exception 'invalid_reference' using errcode = '22023'; end if;
  update public.coaching_payments set status = 'paid', method = p_method, paid_at = coalesce(p_paid_at, now()),
    reference = coalesce(nullif(btrim(p_reference), ''), reference), checkout_url = null, checkout_expires_at = null
  where id = v.id;
  perform private.write_audit(v.organization_id, 'payment.recorded', 'coaching_payment', v.id::text, jsonb_build_object('method', p_method));
end $$;

create or replace function public.mark_payment_failed(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.status <> 'open' then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.coaching_payments set status = 'failed', failure_count = failure_count + 1 where id = v.id;
  perform private.write_audit(v.organization_id, 'payment.failed', 'coaching_payment', v.id::text, '{}'::jsonb);
end $$;

create or replace function public.reopen_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.status <> 'failed' then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.coaching_payments set status = 'open' where id = v.id;
end $$;

-- Stornieren (nicht bezahlt). Eine ausgestellte Rechnung bleibt als storniert erhalten (keine Lücke in der Nummernfolge).
create or replace function public.void_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.status not in ('open', 'failed') then raise exception 'invalid_status' using errcode = '22023'; end if;
  update public.coaching_payments set status = 'void', checkout_url = null, checkout_expires_at = null where id = v.id;
  perform private.write_audit(v.organization_id, 'payment.voided', 'coaching_payment', v.id::text, '{}'::jsonb);
end $$;

-- Erstattung manuell dokumentieren (Stripe-Erstattungen laufen über Stripe und werden per Webhook übernommen)
create or replace function public.record_refund(p_payment uuid, p_amount_cents int)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments; v_total int;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.status not in ('paid', 'partially_refunded') then raise exception 'invalid_status' using errcode = '22023'; end if;
  if v.method = 'stripe' then raise exception 'stripe_refund_via_stripe' using errcode = '22023'; end if;
  if p_amount_cents is null or p_amount_cents < 1 then raise exception 'invalid_amount' using errcode = '22023'; end if;
  v_total := v.refunded_cents + p_amount_cents;
  if v_total > v.amount_cents then raise exception 'refund_exceeds' using errcode = '22023'; end if;
  update public.coaching_payments set refunded_cents = v_total,
    status = case when v_total = v.amount_cents then 'refunded'::public.payment_status else 'partially_refunded'::public.payment_status end
  where id = v.id;
  perform private.write_audit(v.organization_id, 'payment.refunded', 'coaching_payment', v.id::text, jsonb_build_object('amount_cents', p_amount_cents));
end $$;

-- Rechnung ausstellen: fortlaufende Nummer, unveränderlicher Snapshot von Aussteller, Empfänger, Leistung und Steuer
create or replace function public.issue_invoice(p_payment uuid, p_recipient jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.coaching_payments; s public.payment_settings; o public.organizations; c public.clients;
  v_no text; v_net int; v_tax int; v_rate int; v_issued timestamptz := now(); v_rec jsonb;
begin
  v := private.load_payment_for_manager(p_payment);
  if v.invoice_number is not null then raise exception 'invoice_exists' using errcode = '22023'; end if;
  if v.status = 'void' then raise exception 'invalid_status' using errcode = '22023'; end if;
  select * into o from public.organizations where id = v.organization_id;
  select * into c from public.clients where id = v.client_id;
  if coalesce(o.legal_name, o.name) is null or o.address_line1 is null or o.postal_code is null or o.city is null then
    raise exception 'issuer_incomplete' using errcode = '22023';
  end if;
  -- Empfänger: nur bekannte Felder übernehmen
  v_rec := jsonb_build_object(
    'name', left(coalesce(nullif(btrim(p_recipient ->> 'name'), ''), c.first_name || ' ' || c.last_name), 160),
    'address', left(coalesce(btrim(p_recipient ->> 'address'), ''), 200),
    'postalCode', left(coalesce(btrim(p_recipient ->> 'postalCode'), ''), 20),
    'city', left(coalesce(btrim(p_recipient ->> 'city'), ''), 100),
    'country', left(coalesce(btrim(p_recipient ->> 'country'), ''), 60));
  if (v_rec ->> 'address') = '' or (v_rec ->> 'city') = '' then raise exception 'recipient_incomplete' using errcode = '22023'; end if;
  insert into public.payment_settings (organization_id) values (v.organization_id) on conflict (organization_id) do nothing;
  -- Zeilensperre: fortlaufende Nummer auch bei gleichzeitigen Anfragen
  select * into s from public.payment_settings where organization_id = v.organization_id for update;
  if s.tax_mode = 'standard' and s.tax_number is null and o.vat_id is null then raise exception 'tax_id_missing' using errcode = '22023'; end if;
  v_no := s.invoice_prefix || lpad(s.next_invoice_number::text, 5, '0');
  update public.payment_settings set next_invoice_number = next_invoice_number + 1 where organization_id = v.organization_id;
  v_rate := case when s.tax_mode = 'standard' then s.tax_rate_bps else 0 end;
  v_net := round(v.amount_cents * 10000.0 / (10000 + v_rate));
  v_tax := v.amount_cents - v_net;
  update public.coaching_payments set invoice_number = v_no, invoice_issued_at = v_issued, invoice = jsonb_build_object(
    'number', v_no, 'issuedAt', v_issued, 'dueDate', v.due_date,
    'issuer', jsonb_build_object('name', coalesce(o.legal_name, o.name), 'address', o.address_line1, 'postalCode', o.postal_code, 'city', o.city,
      'country', o.country, 'vatId', o.vat_id, 'taxNumber', s.tax_number),
    'recipient', v_rec || jsonb_build_object('clientNumber', c.client_number),
    'items', jsonb_build_array(jsonb_build_object('description', v.description, 'quantity', 1, 'amountCents', v.amount_cents)),
    'servicePeriod', jsonb_build_object('start', v.service_period_start, 'end', v.service_period_end),
    'currency', v.currency, 'taxMode', s.tax_mode, 'taxRateBps', v_rate, 'netCents', v_net, 'taxCents', v_tax, 'grossCents', v.amount_cents,
    'bank', case when s.iban is not null then jsonb_build_object('holder', s.account_holder, 'iban', s.iban, 'bic', s.bic, 'bankName', s.bank_name) end,
    'footer', s.invoice_footer)
  where id = v.id;
  perform private.write_audit(v.organization_id, 'invoice.issued', 'coaching_payment', v.id::text, jsonb_build_object('number', v_no));
  return v_no;
end $$;

-- Zahlungsübersicht (Kennzahlen) für das Team
create or replace function public.payment_stats(p_org uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission(p_org, 'payments.view') then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'openCents', coalesce(sum(amount_cents) filter (where status = 'open'), 0),
      'openCount', count(*) filter (where status = 'open'),
      'overdueCount', count(*) filter (where status = 'open' and due_date < current_date),
      'overdueCents', coalesce(sum(amount_cents) filter (where status = 'open' and due_date < current_date), 0),
      'failedCount', count(*) filter (where status = 'failed'),
      'paidCents', coalesce(sum(amount_cents - refunded_cents) filter (where status in ('paid', 'partially_refunded') and paid_at::date between p_from and p_to), 0),
      'refundedCents', coalesce(sum(refunded_cents) filter (where refunded_cents > 0 and paid_at::date between p_from and p_to), 0)
    )
    from public.coaching_payments p
    where p.organization_id = p_org
      and (private.can_staff_client_perm(p.client_id, 'payments.view') or private.can_staff_client_perm(p.client_id, 'payments.manage'))
  );
end $$;

-- Tarif-Funktionen der eigenen Organisation (auch für Kunden: steuert sichtbare Module der Kunden-App)
create or replace function public.my_org_features(p_org uuid)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return array(select jsonb_array_elements_text(private.org_entitlements(p_org) -> 'features'));
end $$;

-- Plattformgebühr für Connect-Zahlungen (Basispunkte, Standard 0 = keine Gebühr; nur Super-Admin ändert system_settings)
insert into public.system_settings (key, value) values ('payments.platform_fee_bps', '0'::jsonb) on conflict (key) do nothing;

revoke execute on function public.record_payment(uuid, public.payment_method, timestamptz, text) from public, anon;
revoke execute on function public.mark_payment_failed(uuid) from public, anon;
revoke execute on function public.reopen_payment(uuid) from public, anon;
revoke execute on function public.void_payment(uuid) from public, anon;
revoke execute on function public.record_refund(uuid, int) from public, anon;
revoke execute on function public.issue_invoice(uuid, jsonb) from public, anon;
revoke execute on function public.payment_stats(uuid, date, date) from public, anon;
revoke execute on function public.my_org_features(uuid) from public, anon;
grant execute on function public.record_payment(uuid, public.payment_method, timestamptz, text) to authenticated;
grant execute on function public.mark_payment_failed(uuid) to authenticated;
grant execute on function public.reopen_payment(uuid) to authenticated;
grant execute on function public.void_payment(uuid) to authenticated;
grant execute on function public.record_refund(uuid, int) to authenticated;
grant execute on function public.issue_invoice(uuid, jsonb) to authenticated;
grant execute on function public.payment_stats(uuid, date, date) to authenticated;
grant execute on function public.my_org_features(uuid) to authenticated;
grant execute on all functions in schema private to authenticated;
