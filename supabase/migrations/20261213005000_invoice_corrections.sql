-- Storno- und Korrekturbelege zu ausgestellten Rechnungen (Entscheidung des Inhabers 2026-12-13, Portal-Test P2-36).
-- Wird eine Forderung mit Rechnung storniert, entsteht automatisch eine Stornorechnung über den vollen Betrag;
-- jede Erstattung (manuell oder über Stripe) erzeugt eine Rechnungskorrektur über den erstatteten Betrag.
-- Beide Belege haben eine eigene fortlaufende Nummer, ein eigenes Datum, verweisen auf die Originalrechnung
-- und sind unveränderlich. Die Originalrechnung bleibt unverändert erhalten (§ 14 UStG, GoBD).

alter table public.payment_settings
  add column correction_prefix text not null default 'RK-' check (correction_prefix ~ '^[A-Za-z0-9._/-]{0,12}$'),
  add column next_correction_number int not null default 1 check (next_correction_number between 1 and 99999999);

drop trigger payment_settings_protect on public.payment_settings;
create trigger payment_settings_protect before update on public.payment_settings for each row
  execute function private.protect_columns('organization_id', 'next_invoice_number', 'next_correction_number', 'created_at');

create type public.invoice_correction_kind as enum ('cancellation', 'refund');

create table public.invoice_corrections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  payment_id uuid not null references public.coaching_payments (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.invoice_correction_kind not null,
  number text not null,
  issued_at timestamptz not null default now(),
  -- Beträge positiv gespeichert; auf dem Beleg erscheinen sie als Minderung
  gross_cents int not null check (gross_cents > 0),
  net_cents int not null,
  tax_cents int not null,
  currency text not null,
  document jsonb not null,
  created_at timestamptz not null default now(),
  unique (organization_id, number)
);
create index invoice_corrections_payment_idx on public.invoice_corrections (payment_id);
create index invoice_corrections_org_issued_idx on public.invoice_corrections (organization_id, issued_at);

alter table public.invoice_corrections enable row level security;
-- Lesen wie Forderungen: Team mit Zahlungsrecht und die eigene Kundin/der eigene Kunde. Schreiben nur über den Trigger.
create policy invoice_corrections_read on public.invoice_corrections for select to authenticated using (
  private.can_staff_client_perm(client_id, 'payments.view') or private.can_staff_client_perm(client_id, 'payments.manage') or private.is_own_client(client_id)
);
grant select on public.invoice_corrections to authenticated;

create or replace function private.create_invoice_correction(p public.coaching_payments, p_kind public.invoice_correction_kind, p_gross int)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.payment_settings; v_no text; v_rate int; v_net int; v_tax int; v_inv jsonb := p.invoice; v_issued timestamptz := now();
begin
  if v_inv is null or p_gross is null or p_gross < 1 then return; end if;
  insert into public.payment_settings (organization_id) values (p.organization_id) on conflict (organization_id) do nothing;
  select * into s from public.payment_settings where organization_id = p.organization_id for update;
  v_no := s.correction_prefix || lpad(s.next_correction_number::text, 5, '0');
  update public.payment_settings set next_correction_number = next_correction_number + 1 where organization_id = p.organization_id;
  v_rate := coalesce((v_inv ->> 'taxRateBps')::int, 0);
  -- Storno: exakt die Beträge der Rechnung; Erstattung: Steuer anteilig aus dem Bruttobetrag
  if p_kind = 'cancellation' then
    v_net := coalesce((v_inv ->> 'netCents')::int, p_gross); v_tax := coalesce((v_inv ->> 'taxCents')::int, 0);
  else
    v_net := round(p_gross * 10000.0 / (10000 + v_rate)); v_tax := p_gross - v_net;
  end if;
  insert into public.invoice_corrections (organization_id, payment_id, client_id, kind, number, issued_at, gross_cents, net_cents, tax_cents, currency, document)
  values (p.organization_id, p.id, p.client_id, p_kind, v_no, v_issued, p_gross, v_net, v_tax, p.currency,
    (v_inv - 'number' - 'issuedAt' - 'dueDate' - 'bank' - 'items' - 'netCents' - 'taxCents' - 'grossCents') || jsonb_build_object(
      'kind', p_kind, 'number', v_no, 'issuedAt', v_issued,
      'refersTo', jsonb_build_object('number', v_inv ->> 'number', 'issuedAt', v_inv ->> 'issuedAt'),
      'items', jsonb_build_array(jsonb_build_object('description', coalesce(v_inv -> 'items' -> 0 ->> 'description', p.description), 'quantity', 1, 'amountCents', -p_gross)),
      'netCents', -v_net, 'taxCents', -v_tax, 'grossCents', -p_gross));
  perform private.write_audit(p.organization_id, 'invoice.correction_issued', 'coaching_payment', p.id::text,
    jsonb_build_object('number', v_no, 'kind', p_kind, 'amount_cents', p_gross));
end $$;
revoke all on function private.create_invoice_correction(public.coaching_payments, public.invoice_correction_kind, int) from public, anon, authenticated;

create or replace function private.coaching_payments_corrections()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.invoice_number is null then return new; end if;
  if new.status = 'void' and old.status is distinct from 'void' then
    perform private.create_invoice_correction(new, 'cancellation', new.amount_cents);
  end if;
  if new.refunded_cents > old.refunded_cents then
    perform private.create_invoice_correction(new, 'refund', new.refunded_cents - old.refunded_cents);
  end if;
  return new;
end $$;
create trigger coaching_payments_corrections after update of status, refunded_cents on public.coaching_payments
  for each row execute function private.coaching_payments_corrections();
