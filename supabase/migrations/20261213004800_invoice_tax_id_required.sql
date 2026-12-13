-- Rechnungen nur mit Steuernummer oder USt-IdNr. – auch bei Kleinunternehmern (§ 14 Abs. 4 Nr. 2 UStG).
-- Bisher wurde das nur bei Regelbesteuerung geprüft (Portal-Test 2026-12-13, Entscheidung des Inhabers: sperren).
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
  if nullif(btrim(coalesce(s.tax_number, '')), '') is null and nullif(btrim(coalesce(o.vat_id, '')), '') is null then raise exception 'tax_id_missing' using errcode = '22023'; end if;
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
