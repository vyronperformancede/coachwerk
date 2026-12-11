-- Freigegebene Standardpreise (Tarifauftrag vom 11.12.2026, Vorschau und Stripe-Testmodus).
-- Quelle für Preisseite, Abo-Seite und Super-Admin bleibt public.plan_prices. Idempotent: ein zweiter Lauf
-- (oder ein Lauf auf vorhandenen Testdaten) führt zum selben Ergebnis.
-- Stripe-Preis-IDs werden hier bewusst NICHT gesetzt: sie werden mit `pnpm billing:stripe-sync` aus der
-- Stripe-Sandbox zugeordnet (fehlende oder abweichende ID = Checkout gesperrt).

-- ---------------------------------------------------------------------
-- Tarife: Limits und Leistungsbeschreibung laut Freigabe
-- ---------------------------------------------------------------------
update public.subscription_plans set
  max_active_clients = 5, max_staff = 1, storage_mb = 2048, contact_sales = false, archived_at = null,
  description = 'Kundenverwaltung, Trainingsplanung, Workout-Tracking, Check-ins, Fortschritt und Nachrichten'
where key = 'starter';
update public.subscription_plans set
  max_active_clients = 25, max_staff = 2, storage_mb = 10240, contact_sales = false, archived_at = null,
  description = 'Alle Starter-Leistungen plus Ernährung, Vorlagen, Automatisierungen, PDF-Berichte, Terminbuchung, CRM und Statistiken'
where key = 'professional';
update public.subscription_plans set
  max_active_clients = 100, max_staff = 10, storage_mb = 51200, contact_sales = false, archived_at = null,
  description = 'Alle Professional-Leistungen plus Teamverwaltung, eigenes Branding im Portal, Finanzübersichten, Zahlungsintegration und individuelle Automatisierungen'
where key = 'business';
update public.subscription_plans set
  max_active_clients = null, max_staff = null, storage_mb = null, contact_sales = true, archived_at = null,
  description = 'Alle Business-Leistungen plus Integrationen wie API und Webhooks. Plätze, Speicher und Konditionen werden im Angebot vereinbart.'
where key = 'enterprise';

-- ---------------------------------------------------------------------
-- Beträge in Eurocent je Tarif und Intervall
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  v_plan uuid;
  v_old public.plan_prices;
begin
  for r in
    select * from (values
      ('starter', 'month'::public.plan_interval, 1999), ('starter', 'year'::public.plan_interval, 19990),
      ('professional', 'month'::public.plan_interval, 4999), ('professional', 'year'::public.plan_interval, 49990),
      ('business', 'month'::public.plan_interval, 12999), ('business', 'year'::public.plan_interval, 129990)
    ) as t(plan_key, iv, cents)
  loop
    select id into v_plan from public.subscription_plans where key = r.plan_key;
    if v_plan is null then continue; end if;
    select * into v_old from public.plan_prices where plan_id = v_plan and interval = r.iv;
    if v_old.id is null then
      insert into public.plan_prices (plan_id, interval, amount_cents, currency, is_active)
      values (v_plan, r.iv, r.cents, 'EUR', true);
    elsif v_old.amount_cents is distinct from r.cents or v_old.currency <> 'EUR' then
      -- Betrag ändert sich: die bisherige Stripe-Preis-ID gehört zum alten Betrag. Sie wird als inaktiver
      -- Bestandspreis aufbewahrt, damit Webhooks bestehender Testabos weiter einem Tarif zugeordnet werden.
      update public.plan_prices set amount_cents = r.cents, currency = 'EUR', stripe_price_id = null, is_active = true
      where id = v_old.id;
      if v_old.stripe_price_id is not null
         and not exists (select 1 from public.plan_price_variants where stripe_price_id = v_old.stripe_price_id) then
        insert into public.plan_price_variants (plan_id, interval, kind, label, amount_cents, currency, stripe_price_id, is_active, note)
        values (v_plan, r.iv, 'legacy', 'Historischer Testpreis', v_old.amount_cents, v_old.currency, v_old.stripe_price_id, false,
                'Automatisch übernommen bei Einführung der Standardpreise (nur für bestehende Testabos).');
      end if;
    else
      update public.plan_prices set is_active = true where id = v_old.id and not is_active;
    end if;
  end loop;
end $$;

-- Enterprise hat keine Self-Service-Preise
delete from public.plan_prices pp using public.subscription_plans p
where p.id = pp.plan_id and p.key = 'enterprise' and pp.stripe_price_id is null;

-- ---------------------------------------------------------------------
-- Veröffentlichung der Preise im Produktivbetrieb (separate Entscheidung des Betreibers)
-- ---------------------------------------------------------------------
insert into public.system_settings (key, value) values ('billing.prices_published', '{"enabled": false}'::jsonb)
on conflict (key) do nothing;

create or replace function private.validate_system_setting()
returns trigger language plpgsql as $$
begin
  if new.key = 'system.maintenance' and not (
    jsonb_typeof(new.value -> 'enabled') = 'boolean' and jsonb_typeof(new.value -> 'message') = 'string' and char_length(new.value ->> 'message') <= 500
  ) then raise exception 'invalid_setting' using errcode = '22023'; end if;
  if new.key = 'system.announcement' and not (
    jsonb_typeof(new.value -> 'enabled') = 'boolean' and jsonb_typeof(new.value -> 'message') = 'string' and char_length(new.value ->> 'message') <= 500
    and new.value ->> 'tone' in ('info', 'warning', 'success')
  ) then raise exception 'invalid_setting' using errcode = '22023'; end if;
  if new.key in ('billing.promotion_codes', 'billing.prices_published') and coalesce(jsonb_typeof(new.value -> 'enabled'), '') <> 'boolean' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Für Preisseite und Abo-Seite lesbar (enthält nur einen Schalter)
create or replace function public.billing_prices_published()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select (value ->> 'enabled')::boolean from public.system_settings where key = 'billing.prices_published'), false);
$$;
revoke execute on function public.billing_prices_published() from public;
grant execute on function public.billing_prices_published() to anon, authenticated;
