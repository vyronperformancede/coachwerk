-- Coaching-Pakete, Vertragsvorlagen (versioniert, prüfungsbedürftig), Verträge mit digitaler Bestätigung,
-- Kündigung, Verlängerung und Vertragsprotokoll.
-- Vertragsinhalte sind nach dem Versand unveränderlich (Snapshot + SHA-256). Statuswechsel nur über RPCs.

create type public.contract_status as enum ('draft', 'pending', 'active', 'cancelled', 'ended', 'void');
create type public.billing_interval as enum ('one_time', 'monthly', 'quarterly', 'yearly');

create table public.contract_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  body text not null check (char_length(body) between 1 and 60000),
  version int not null default 1,
  -- Bestätigung des Coaches, dass die Vorlage rechtlich geprüft wurde; wird bei jeder Textänderung zurückgesetzt
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger contract_templates_touch before update on public.contract_templates for each row execute function private.touch_updated_at();
create trigger contract_templates_protect before update on public.contract_templates for each row
  execute function private.protect_columns('id', 'organization_id', 'version', 'created_at');

create or replace function private.contract_template_version()
returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body then
    new.version := old.version + 1;
    new.reviewed_at := null;
    new.reviewed_by := null;
  end if;
  if new.reviewed_at is not null and new.reviewed_at is distinct from old.reviewed_at then
    new.reviewed_at := now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end $$;
create trigger contract_templates_version before update on public.contract_templates for each row execute function private.contract_template_version();

create table public.coaching_packages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 4000),
  billing public.billing_interval not null default 'monthly',
  -- NULL = Preis wird individuell im Vertrag festgelegt
  price_cents int check (price_cents is null or price_cents between 0 and 100000000),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  -- NULL = unbefristet
  duration_months int check (duration_months between 1 and 120),
  min_term_months int not null default 0 check (min_term_months between 0 and 120),
  notice_days int not null default 30 check (notice_days between 0 and 365),
  trial_days int not null default 0 check (trial_days between 0 and 90),
  auto_renew boolean not null default true,
  renewal_months int check (renewal_months between 1 and 24),
  services text[] not null default '{}' check (cardinality(services) <= 30),
  max_clients int check (max_clients between 1 and 100000),
  template_id uuid references public.contract_templates (id) on delete set null,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger coaching_packages_touch before update on public.coaching_packages for each row execute function private.touch_updated_at();
create trigger coaching_packages_protect before update on public.coaching_packages for each row
  execute function private.protect_columns('id', 'organization_id', 'created_at');

create table public.coaching_contracts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  package_id uuid references public.coaching_packages (id) on delete set null,
  template_id uuid references public.contract_templates (id) on delete set null,
  template_version int,
  lead_id uuid references public.leads (id) on delete set null,
  status public.contract_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 160),
  billing public.billing_interval not null,
  price_cents int check (price_cents is null or price_cents between 0 and 100000000),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  start_date date not null,
  end_date date,
  min_term_end date,
  notice_days int not null default 30 check (notice_days between 0 and 365),
  trial_days int not null default 0 check (trial_days between 0 and 90),
  auto_renew boolean not null default false,
  renewal_months int check (renewal_months between 1 and 24),
  services text[] not null default '{}' check (cardinality(services) <= 30),
  individual_terms text check (char_length(individual_terms) <= 8000),
  -- Beim Versand erzeugter, unveränderlicher Vertragstext
  body text check (char_length(body) <= 80000),
  body_sha256 text check (body_sha256 ~ '^[0-9a-f]{64}$'),
  sent_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_effective_date date,
  cancel_reason text check (char_length(cancel_reason) <= 1000),
  ended_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (min_term_end is null or min_term_end >= start_date),
  check (auto_renew = false or renewal_months is not null)
);
create index coaching_contracts_client_idx on public.coaching_contracts (client_id, created_at desc);
create index coaching_contracts_org_status_idx on public.coaching_contracts (organization_id, status, end_date);
create index coaching_contracts_package_idx on public.coaching_contracts (package_id) where package_id is not null;
create trigger coaching_contracts_touch before update on public.coaching_contracts for each row execute function private.touch_updated_at();
create trigger coaching_contracts_protect before update on public.coaching_contracts for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'status', 'body', 'body_sha256', 'sent_at', 'accepted_at', 'accepted_by',
    'cancelled_at', 'cancelled_by', 'cancel_effective_date', 'cancel_reason', 'ended_at', 'template_version', 'created_by', 'created_at');

create table public.contract_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  contract_id uuid not null references public.coaching_contracts (id) on delete cascade,
  kind text not null check (kind in ('created', 'sent', 'accepted', 'withdrawn', 'cancelled', 'renewed', 'auto_renewed', 'ended')),
  details jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index contract_events_contract_idx on public.contract_events (contract_id, created_at);

-- Fremdschlüssel, die in früheren Modulen vorbereitet wurden
alter table public.clients add constraint clients_package_fk foreign key (package_id) references public.coaching_packages (id) on delete set null;
alter table public.leads add constraint leads_package_fk foreign key (package_id) references public.coaching_packages (id) on delete set null;

-- Konsistenz: Inhalte nach Versand gesperrt, Bezüge innerhalb der Organisation
create or replace function private.contract_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  if new.package_id is not null and not exists (select 1 from public.coaching_packages p where p.id = new.package_id and p.organization_id = new.organization_id) then
    raise exception 'package_org_mismatch' using errcode = '23514';
  end if;
  if new.template_id is not null and not exists (select 1 from public.contract_templates t where t.id = new.template_id and t.organization_id = new.organization_id) then
    raise exception 'template_org_mismatch' using errcode = '23514';
  end if;
  if new.lead_id is not null and not exists (select 1 from public.leads l where l.id = new.lead_id and l.organization_id = new.organization_id) then
    raise exception 'lead_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger coaching_contracts_consistency before insert or update on public.coaching_contracts for each row execute function private.contract_consistency();

-- Sperre für API-Rollen (Invoker-Trigger: current_user ist hier die aufrufende Rolle, in RPCs der Funktionsbesitzer)
create or replace function private.contract_lock()
returns trigger language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' and (new.status <> 'draft' or new.body is not null or new.body_sha256 is not null or new.sent_at is not null
      or new.accepted_at is not null or new.cancelled_at is not null or new.ended_at is not null) then
    raise exception 'contract_protected' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.status <> 'draft'
     and (new.title, new.billing, new.price_cents, new.currency, new.start_date, new.end_date, new.min_term_end, new.notice_days, new.trial_days,
          new.auto_renew, new.renewal_months, new.services, new.individual_terms, new.package_id, new.template_id, new.lead_id)
         is distinct from
         (old.title, old.billing, old.price_cents, old.currency, old.start_date, old.end_date, old.min_term_end, old.notice_days, old.trial_days,
          old.auto_renew, old.renewal_months, old.services, old.individual_terms, old.package_id, old.template_id, old.lead_id) then
    raise exception 'contract_locked' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger coaching_contracts_lock before insert or update on public.coaching_contracts for each row execute function private.contract_lock();

create or replace function private.package_template_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.template_id is not null and not exists (select 1 from public.contract_templates t where t.id = new.template_id and t.organization_id = new.organization_id) then
    raise exception 'template_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger coaching_packages_template_org before insert or update on public.coaching_packages for each row execute function private.package_template_org();

-- Paket-Zuordnung bei Kunden/Interessenten nur innerhalb der Organisation
create or replace function private.package_ref_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.package_id is not null and not exists (select 1 from public.coaching_packages p where p.id = new.package_id and p.organization_id = new.organization_id) then
    raise exception 'package_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger clients_package_org before insert or update of package_id on public.clients for each row execute function private.package_ref_org();
create trigger leads_package_org before insert or update of package_id on public.leads for each row execute function private.package_ref_org();

create or replace function private.contract_event(p_contract public.coaching_contracts, p_kind text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.contract_events (organization_id, contract_id, kind, details, actor_id)
  values (p_contract.organization_id, p_contract.id, p_kind, p_details, auth.uid());
$$;

create or replace function private.contract_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.contract_event(new, 'created');
  return new;
end $$;
create trigger coaching_contracts_created after insert on public.coaching_contracts for each row execute function private.contract_created();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.contract_templates enable row level security;
alter table public.coaching_packages enable row level security;
alter table public.coaching_contracts enable row level security;
alter table public.contract_events enable row level security;

create policy contract_templates_all on public.contract_templates for all to authenticated
  using (private.has_permission(organization_id, 'contracts.manage'))
  with check (private.has_permission(organization_id, 'contracts.manage'));

create policy coaching_packages_select on public.coaching_packages for select to authenticated using (private.is_org_staff(organization_id));
create policy coaching_packages_write on public.coaching_packages for all to authenticated
  using (private.has_permission(organization_id, 'contracts.manage'))
  with check (private.has_permission(organization_id, 'contracts.manage'));

create policy coaching_contracts_select on public.coaching_contracts for select to authenticated using (
  private.can_staff_client_perm(client_id, 'contracts.manage') or (status <> 'draft' and private.is_own_client(client_id))
);
create policy coaching_contracts_insert on public.coaching_contracts for insert to authenticated with check (
  private.can_staff_client_perm(client_id, 'contracts.manage') and created_by = (select auth.uid())
);
create policy coaching_contracts_update on public.coaching_contracts for update to authenticated
  using (private.can_staff_client_perm(client_id, 'contracts.manage'))
  with check (private.can_staff_client_perm(client_id, 'contracts.manage'));
create policy coaching_contracts_delete on public.coaching_contracts for delete to authenticated using (
  status in ('draft', 'void') and private.can_staff_client_perm(client_id, 'contracts.manage')
);

create policy contract_events_select on public.contract_events for select to authenticated using (
  exists (select 1 from public.coaching_contracts c where c.id = contract_id
          and (private.can_staff_client_perm(c.client_id, 'contracts.manage') or (c.status <> 'draft' and private.is_own_client(c.client_id))))
);

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

create or replace function private.load_contract_for_staff(p_contract uuid)
returns public.coaching_contracts language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts;
begin
  select * into v from public.coaching_contracts where id = p_contract for update;
  if v.id is null or not private.can_staff_client_perm(v.client_id, 'contracts.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return v;
end $$;

-- Versand: Entwurf → zur Bestätigung beim Kunden. Der Vertragstext wird als Snapshot gespeichert.
create or replace function public.send_contract(p_contract uuid, p_body text)
returns text language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts; v_pkg public.coaching_packages; v_hash text; v_ver int;
begin
  v := private.load_contract_for_staff(p_contract);
  if v.status <> 'draft' then raise exception 'not_draft' using errcode = '22023'; end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 80000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  if v.package_id is not null then
    select * into v_pkg from public.coaching_packages where id = v.package_id;
    if v_pkg.max_clients is not null and (select count(*) from public.coaching_contracts c where c.package_id = v.package_id
        and c.status in ('pending', 'active', 'cancelled') and c.id <> v.id) >= v_pkg.max_clients then
      raise exception 'package_full' using errcode = '23514';
    end if;
  end if;
  if v.template_id is not null then select version into v_ver from public.contract_templates where id = v.template_id; end if;
  v_hash := encode(extensions.digest(convert_to(p_body, 'UTF8'), 'sha256'), 'hex');
  update public.coaching_contracts set status = 'pending', body = p_body, body_sha256 = v_hash, sent_at = now(), template_version = v_ver where id = v.id;
  perform private.contract_event(v, 'sent', jsonb_build_object('sha256', v_hash));
  perform private.write_audit(v.organization_id, 'contract.sent', 'contract', v.id::text, '{}'::jsonb);
  -- Angebot an einen Interessenten: Pipeline-Status nachziehen
  if v.lead_id is not null then
    update public.leads set status = 'offer_sent' where id = v.lead_id and status in ('new', 'contacted', 'call_scheduled');
  end if;
  return v_hash;
end $$;

-- Digitale Bestätigung durch den Kunden. Der Hash stellt sicher, dass genau der angezeigte Text bestätigt wird.
create or replace function public.accept_contract(p_contract uuid, p_sha256 text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts;
begin
  select * into v from public.coaching_contracts where id = p_contract for update;
  if v.id is null or not private.is_own_client(v.client_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.status <> 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
  if p_sha256 is distinct from v.body_sha256 then raise exception 'content_changed' using errcode = '22023'; end if;
  update public.coaching_contracts set status = 'active', accepted_at = now(), accepted_by = auth.uid() where id = v.id;
  update public.clients set package_id = coalesce(v.package_id, package_id), coaching_start = v.start_date, coaching_end = v.end_date where id = v.client_id;
  perform private.contract_event(v, 'accepted', jsonb_build_object('sha256', v.body_sha256));
  perform private.write_audit(v.organization_id, 'contract.accepted', 'contract', v.id::text, '{}'::jsonb);
end $$;

-- Zurückziehen eines Entwurfs/unbestätigten Vertrags
create or replace function public.withdraw_contract(p_contract uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts;
begin
  v := private.load_contract_for_staff(p_contract);
  if v.status not in ('draft', 'pending') then raise exception 'not_withdrawable' using errcode = '22023'; end if;
  update public.coaching_contracts set status = 'void' where id = v.id;
  perform private.contract_event(v, 'withdrawn');
end $$;

-- Frühestmögliches Vertragsende bei Kündigung zum Datum p_on
create or replace function public.contract_cancel_date(p_contract uuid, p_on date default current_date)
returns date language plpgsql stable security definer set search_path = '' as $$
declare v public.coaching_contracts; v_earliest date; v_end date; v_step interval;
begin
  select * into v from public.coaching_contracts where id = p_contract;
  if v.id is null or not (private.can_staff_client_perm(v.client_id, 'contracts.manage') or private.is_own_client(v.client_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_earliest := greatest(p_on + v.notice_days, coalesce(v.min_term_end, p_on), v.start_date);
  if v.end_date is null then return v_earliest; end if;
  if not v.auto_renew then return v.end_date; end if;
  v_end := v.end_date;
  v_step := make_interval(months => v.renewal_months);
  while v_end < v_earliest loop
    v_end := (v_end + v_step)::date;
  end loop;
  return v_end;
end $$;

-- Kündigung durch Kunde oder berechtigtes Team
create or replace function public.cancel_contract(p_contract uuid, p_reason text default null)
returns date language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts; v_eff date;
begin
  select * into v from public.coaching_contracts where id = p_contract for update;
  if v.id is null or not (private.can_staff_client_perm(v.client_id, 'contracts.manage') or private.is_own_client(v.client_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v.status <> 'active' then raise exception 'not_active' using errcode = '22023'; end if;
  if char_length(coalesce(p_reason, '')) > 1000 then raise exception 'invalid_reason' using errcode = '22023'; end if;
  v_eff := public.contract_cancel_date(p_contract, current_date);
  update public.coaching_contracts set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_effective_date = v_eff,
    cancel_reason = nullif(btrim(coalesce(p_reason, '')), '') where id = v.id;
  update public.clients set coaching_end = v_eff where id = v.client_id;
  perform private.contract_event(v, 'cancelled', jsonb_build_object('effective', v_eff, 'by_client', private.is_own_client(v.client_id)));
  perform private.write_audit(v.organization_id, 'contract.cancelled', 'contract', v.id::text, '{}'::jsonb);
  return v_eff;
end $$;

-- Manuelle Verlängerung (Team): Laufzeitende um p_months verschieben
create or replace function public.renew_contract(p_contract uuid, p_months int)
returns date language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts; v_end date;
begin
  v := private.load_contract_for_staff(p_contract);
  if v.status <> 'active' or v.end_date is null then raise exception 'not_renewable' using errcode = '22023'; end if;
  if p_months is null or p_months not between 1 and 60 then raise exception 'invalid_months' using errcode = '22023'; end if;
  v_end := (v.end_date + make_interval(months => p_months))::date;
  update public.coaching_contracts set end_date = v_end where id = v.id;
  update public.clients set coaching_end = v_end where id = v.client_id;
  perform private.contract_event(v, 'renewed', jsonb_build_object('months', p_months, 'end_date', v_end));
  perform private.write_audit(v.organization_id, 'contract.renewed', 'contract', v.id::text, jsonb_build_object('months', p_months));
  return v_end;
end $$;

-- Vorzeitiges Beenden durch das Team (z. B. Aufhebungsvereinbarung)
create or replace function public.end_contract(p_contract uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts;
begin
  v := private.load_contract_for_staff(p_contract);
  if v.status not in ('active', 'cancelled') then raise exception 'not_active' using errcode = '22023'; end if;
  update public.coaching_contracts set status = 'ended', ended_at = now() where id = v.id;
  update public.clients set coaching_end = least(coalesce(coaching_end, current_date), current_date) where id = v.client_id;
  perform private.contract_event(v, 'ended', jsonb_build_object('manual', true));
  perform private.write_audit(v.organization_id, 'contract.ended', 'contract', v.id::text, '{}'::jsonb);
end $$;

-- Systemjob (täglich): automatische Verlängerung und Vertragsende. Nur service_role.
create or replace function public.process_contract_lifecycle()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.coaching_contracts; v_end date; n_renew int := 0; n_end int := 0;
begin
  for v in select * from public.coaching_contracts where status = 'active' and end_date is not null and end_date < current_date for update loop
    if v.auto_renew then
      v_end := v.end_date;
      while v_end < current_date loop v_end := (v_end + make_interval(months => v.renewal_months))::date; end loop;
      update public.coaching_contracts set end_date = v_end where id = v.id;
      update public.clients set coaching_end = v_end where id = v.client_id;
      perform private.contract_event(v, 'auto_renewed', jsonb_build_object('end_date', v_end));
      n_renew := n_renew + 1;
    else
      update public.coaching_contracts set status = 'ended', ended_at = now() where id = v.id;
      perform private.contract_event(v, 'ended', '{}'::jsonb);
      n_end := n_end + 1;
    end if;
  end loop;
  for v in select * from public.coaching_contracts where status = 'cancelled' and cancel_effective_date < current_date for update loop
    update public.coaching_contracts set status = 'ended', ended_at = now() where id = v.id;
    perform private.contract_event(v, 'ended', '{}'::jsonb);
    n_end := n_end + 1;
  end loop;
  return jsonb_build_object('renewed', n_renew, 'ended', n_end);
end $$;

revoke execute on function public.send_contract(uuid, text) from public, anon;
revoke execute on function public.accept_contract(uuid, text) from public, anon;
revoke execute on function public.withdraw_contract(uuid) from public, anon;
revoke execute on function public.contract_cancel_date(uuid, date) from public, anon;
revoke execute on function public.cancel_contract(uuid, text) from public, anon;
revoke execute on function public.renew_contract(uuid, int) from public, anon;
revoke execute on function public.end_contract(uuid) from public, anon;
revoke execute on function public.process_contract_lifecycle() from public, anon, authenticated;
grant execute on function public.send_contract(uuid, text) to authenticated;
grant execute on function public.accept_contract(uuid, text) to authenticated;
grant execute on function public.withdraw_contract(uuid) to authenticated;
grant execute on function public.contract_cancel_date(uuid, date) to authenticated;
grant execute on function public.cancel_contract(uuid, text) to authenticated;
grant execute on function public.renew_contract(uuid, int) to authenticated;
grant execute on function public.end_contract(uuid) to authenticated;
grant execute on function public.process_contract_lifecycle() to service_role;

grant execute on all functions in schema private to authenticated;
