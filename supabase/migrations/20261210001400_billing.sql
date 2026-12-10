-- Zahlungsebene A: Coach bezahlt die Plattform (Stripe Billing).
-- Tarife/Preise/Limits sind vom Super-Admin konfigurierbar. Preise sind bewusst NICHT gesetzt (Freigabe ausstehend).
-- Stripe-Zustand wird ausschließlich über verifizierte Webhooks (service_role) geschrieben.

create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired', 'paused', 'expired');
create type public.plan_interval as enum ('month', 'year');

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 2000),
  -- NULL = unbegrenzt
  max_active_clients int check (max_active_clients >= 0),
  max_staff int check (max_staff >= 1),
  storage_mb int check (storage_mb >= 0),
  features text[] not null default '{}',
  sort int not null default 0,
  is_public boolean not null default true,
  -- Individuelle Konditionen (z. B. Enterprise): kein Self-Service-Checkout
  contact_sales boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subscription_plans_touch before update on public.subscription_plans for each row execute function private.touch_updated_at();

create table public.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  interval public.plan_interval not null,
  -- NULL = Preis noch nicht freigegeben; Checkout ist dann gesperrt
  amount_cents int check (amount_cents >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  stripe_price_id text unique check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, interval)
);
create trigger plan_prices_touch before update on public.plan_prices for each row execute function private.touch_updated_at();

create table public.stripe_customers (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id),
  status public.subscription_status not null,
  interval public.plan_interval,
  stripe_subscription_id text unique check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  stripe_price_id text,
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  -- Schutz vor veralteten/vertauschten Webhook-Events
  stripe_event_created timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function private.touch_updated_at();

-- Individuelle Limits/Funktionen je Organisation (Enterprise, Kulanz) – nur Super-Admin
create table public.organization_entitlement_overrides (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  max_active_clients int check (max_active_clients >= 0),
  max_staff int check (max_staff >= 1),
  storage_mb int check (storage_mb >= 0),
  extra_features text[] not null default '{}',
  note text check (char_length(note) <= 500),
  updated_at timestamptz not null default now()
);

create table public.stripe_events (
  id text primary key check (id ~ '^evt_[A-Za-z0-9]+$'),
  type text not null,
  livemode boolean not null default false,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  error text check (char_length(error) <= 500),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  stripe_invoice_id text not null unique check (stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
  number text,
  status text not null,
  amount_due int not null default 0,
  amount_paid int not null default 0,
  currency text not null default 'EUR',
  hosted_invoice_url text check (hosted_invoice_url ~ '^https://'),
  invoice_pdf text check (invoice_pdf ~ '^https://'),
  period_start timestamptz,
  period_end timestamptz,
  attempted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index billing_invoices_org_idx on public.billing_invoices (organization_id, created_at desc);
create trigger billing_invoices_touch before update on public.billing_invoices for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Standard-Tarife (Vorschlag aus der Spezifikation). Preise bleiben leer bis zur Freigabe.
-- ---------------------------------------------------------------------
insert into public.subscription_plans (key, name, description, max_active_clients, max_staff, storage_mb, features, sort, contact_sales) values
  ('starter', 'Starter', 'Kundenverwaltung, Trainingsplanung, Workout-Tracker, Check-ins, Fortschritt, Nachrichten', 5, 1, 2048,
    array['core'], 10, false),
  ('professional', 'Professional', 'Alle Starter-Funktionen plus Ernährung, Vorlagen, Automatisierungen, PDF-Berichte, Terminbuchung, CRM, Statistiken', 25, 2, 10240,
    array['core', 'nutrition', 'templates', 'automations', 'reports', 'calendar', 'crm', 'analytics'], 20, false),
  ('business', 'Business', 'Alle Professional-Funktionen plus Team, Branding, Finanzübersichten, Zahlungsintegration, individuelle Automatisierungen', 100, 10, 51200,
    array['core', 'nutrition', 'templates', 'automations', 'reports', 'calendar', 'crm', 'analytics', 'team', 'branding', 'finance', 'payments', 'custom_automations'], 30, false),
  ('enterprise', 'Enterprise', 'Individuelle Limits, erweiterte Organisationsverwaltung, zusätzliche Speicheroptionen und Integrationen', null, null, null,
    array['core', 'nutrition', 'templates', 'automations', 'reports', 'calendar', 'crm', 'analytics', 'team', 'branding', 'finance', 'payments', 'custom_automations', 'integrations'], 40, true);
insert into public.plan_prices (plan_id, interval)
select p.id, i from public.subscription_plans p cross join unnest(array['month', 'year']::public.plan_interval[]) i where not p.contact_sales;

insert into public.system_settings (key, value) values
  ('billing.trial', '{"plan": "business", "days": 14}'::jsonb),
  ('billing.grace_days', '7'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Testphase bei Organisationsanlage (ohne Stripe, ohne Zahlungsdaten)
-- ---------------------------------------------------------------------
create or replace function private.start_trial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cfg jsonb; v_plan uuid;
begin
  select value into v_cfg from public.system_settings where key = 'billing.trial';
  select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'business');
  if v_plan is null then return new; end if;
  insert into public.subscriptions (organization_id, plan_id, status, trial_end)
  values (new.id, v_plan, 'trialing', now() + make_interval(days => coalesce((v_cfg ->> 'days')::int, 14)))
  on conflict (organization_id) do nothing;
  return new;
end $$;
create trigger organizations_start_trial after insert on public.organizations for each row execute function private.start_trial();

-- Bestehende Organisationen (Entwicklung) erhalten ebenfalls eine Testphase
insert into public.subscriptions (organization_id, plan_id, status, trial_end)
select o.id, p.id, 'trialing', now() + interval '14 days' from public.organizations o
join public.subscription_plans p on p.key = 'business'
on conflict (organization_id) do nothing;

-- ---------------------------------------------------------------------
-- Berechtigungen aus Tarif (+ Overrides). Nur aktive/zahlende bzw. Testphase berechtigen.
-- ---------------------------------------------------------------------
create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.subscriptions; p public.subscription_plans; o public.organization_entitlement_overrides; v_active boolean; v_grace int;
begin
  select * into s from public.subscriptions where organization_id = p_org;
  if s.id is null then
    return jsonb_build_object('active', false, 'status', 'none', 'features', '[]'::jsonb, 'maxActiveClients', 0, 'maxStaff', 1, 'storageMb', 0);
  end if;
  select * into p from public.subscription_plans where id = s.plan_id;
  select * into o from public.organization_entitlement_overrides where organization_id = p_org;
  select coalesce((value #>> '{}')::int, 7) into v_grace from public.system_settings where key = 'billing.grace_days';
  v_active := case
    when s.status = 'trialing' then s.trial_end is null or s.trial_end > now()
    when s.status = 'active' then true
    -- Kulanzzeit bei fehlgeschlagener Zahlung
    when s.status = 'past_due' then coalesce(s.current_period_end, now()) + make_interval(days => coalesce(v_grace, 7)) > now()
    else false
  end;
  return jsonb_build_object(
    'active', v_active,
    'status', case when s.status = 'trialing' and not v_active then 'expired' else s.status::text end,
    'plan', p.key, 'planName', p.name, 'trialEnd', s.trial_end, 'currentPeriodEnd', s.current_period_end,
    'cancelAtPeriodEnd', s.cancel_at_period_end, 'interval', s.interval, 'hasStripe', s.stripe_subscription_id is not null,
    'features', case when v_active then to_jsonb(array(select distinct unnest(p.features || coalesce(o.extra_features, '{}')))) else '[]'::jsonb end,
    'maxActiveClients', case when v_active then coalesce(o.max_active_clients, p.max_active_clients) else 0 end,
    'unlimitedClients', v_active and coalesce(o.max_active_clients, p.max_active_clients) is null,
    'maxStaff', case when v_active then coalesce(o.max_staff, p.max_staff) else 1 end,
    'unlimitedStaff', v_active and coalesce(o.max_staff, p.max_staff) is null,
    'storageMb', case when v_active then coalesce(o.storage_mb, p.storage_mb) else 0 end,
    'unlimitedStorage', v_active and coalesce(o.storage_mb, p.storage_mb) is null
  );
end $$;

create or replace function private.org_has_feature(p_org uuid, p_feature text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (private.org_entitlements(p_org) -> 'features') ? p_feature;
$$;

-- Für die App: Berechtigungen + Nutzung der eigenen Organisation (nur Teammitglieder)
create or replace function public.my_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.org_entitlements(p_org) || jsonb_build_object('usage', jsonb_build_object(
    'activeClients', (select count(*) from public.clients where organization_id = p_org and status in ('invited', 'onboarding', 'active')),
    'staff', (select count(*) from public.organization_members where organization_id = p_org and status = 'active' and role not in ('client', 'prospect')),
    'storageBytes', (select coalesce(sum(size_bytes), 0) from public.files where organization_id = p_org)
  ));
end $$;

-- Limits durchsetzen (für angemeldete Nutzer; Service-Role/Systemprozesse sind ausgenommen)
create or replace function private.enforce_client_limit()
returns trigger language plpgsql as $$
declare e jsonb; n int;
begin
  -- auth.role() statt current_user: Limits gelten auch in RPCs, die ein Nutzer aufruft (z. B. Einladung annehmen, Lead umwandeln)
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if new.status not in ('invited', 'onboarding', 'active') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('invited', 'onboarding', 'active') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if (e ->> 'unlimitedClients')::boolean then return new; end if;
  select count(*) into n from public.clients where organization_id = new.organization_id and status in ('invited', 'onboarding', 'active') and id <> new.id;
  if n >= coalesce((e ->> 'maxActiveClients')::int, 0) then
    raise exception 'plan_limit_clients' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger clients_plan_limit before insert or update of status on public.clients for each row execute function private.enforce_client_limit();

create or replace function private.enforce_staff_limit()
returns trigger language plpgsql as $$
declare e jsonb; n int;
begin
  -- auth.role() statt current_user: Limits gelten auch in RPCs, die ein Nutzer aufruft (z. B. Einladung annehmen, Lead umwandeln)
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if new.status <> 'active' or new.role in ('client', 'prospect', 'owner') then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' and old.role not in ('client', 'prospect') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if (e ->> 'unlimitedStaff')::boolean then return new; end if;
  select count(*) into n from public.organization_members where organization_id = new.organization_id and status = 'active'
    and role not in ('client', 'prospect') and id <> new.id;
  if n >= coalesce((e ->> 'maxStaff')::int, 1) then
    raise exception 'plan_limit_staff' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger organization_members_plan_limit before insert or update of status, role on public.organization_members for each row execute function private.enforce_staff_limit();

-- Speicherlimit (Upload-Route prüft zusätzlich vor dem Hochladen)
create or replace function private.enforce_storage_limit()
returns trigger language plpgsql as $$
declare e jsonb; used bigint;
begin
  -- auth.role() statt current_user: Limits gelten auch in RPCs, die ein Nutzer aufruft (z. B. Einladung annehmen, Lead umwandeln)
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  e := private.org_entitlements(new.organization_id);
  if (e ->> 'unlimitedStorage')::boolean then return new; end if;
  select coalesce(sum(size_bytes), 0) into used from public.files where organization_id = new.organization_id;
  if used + new.size_bytes > coalesce((e ->> 'storageMb')::bigint, 0) * 1024 * 1024 then
    raise exception 'plan_limit_storage' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger files_plan_limit before insert on public.files for each row execute function private.enforce_storage_limit();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.subscription_plans enable row level security;
alter table public.plan_prices enable row level security;
alter table public.stripe_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.organization_entitlement_overrides enable row level security;
alter table public.stripe_events enable row level security;
alter table public.billing_invoices enable row level security;

-- Tarife und freigegebene Preise sind öffentlich lesbar (Preisseite)
create policy subscription_plans_read on public.subscription_plans for select to anon, authenticated using ((is_public and archived_at is null) or private.is_super_admin());
create policy subscription_plans_admin on public.subscription_plans for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
create policy plan_prices_read on public.plan_prices for select to anon, authenticated using (
  is_active and exists (select 1 from public.subscription_plans p where p.id = plan_id and p.is_public and p.archived_at is null) or private.is_super_admin()
);
create policy plan_prices_admin on public.plan_prices for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());

create policy subscriptions_read on public.subscriptions for select to authenticated using (private.has_permission(organization_id, 'billing.manage') or private.is_super_admin());
create policy stripe_customers_read on public.stripe_customers for select to authenticated using (private.has_permission(organization_id, 'billing.manage'));
create policy billing_invoices_read on public.billing_invoices for select to authenticated using (private.has_permission(organization_id, 'billing.manage') or private.is_super_admin());
create policy entitlement_overrides_admin on public.organization_entitlement_overrides for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
create policy stripe_events_admin on public.stripe_events for select to authenticated using (private.is_super_admin());
-- Schreiben in subscriptions/stripe_*/billing_invoices nur über service_role (Webhook)

revoke execute on function public.my_entitlements(uuid) from public, anon;
grant execute on function public.my_entitlements(uuid) to authenticated;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------
-- Protokoll aller Tarif- und Preisänderungen (Super-Admin)
-- ---------------------------------------------------------------------
create or replace function private.audit_plan_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (null, auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, r ->> 'id',
    case when tg_table_name = 'plan_prices'
      then jsonb_build_object('plan_id', r -> 'plan_id', 'interval', r -> 'interval', 'amount_cents', r -> 'amount_cents', 'stripe_price_id', r -> 'stripe_price_id')
      else jsonb_build_object('key', r -> 'key', 'name', r -> 'name') end);
  return coalesce(new, old);
end $$;
create trigger subscription_plans_audit after insert or update or delete on public.subscription_plans for each row execute function private.audit_plan_change();
create trigger plan_prices_audit after insert or update or delete on public.plan_prices for each row execute function private.audit_plan_change();
