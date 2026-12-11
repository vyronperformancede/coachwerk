-- Testphase für neue Organisationen: 7 statt 14 Tage (Entscheidung Betreiber, 11.12.2026).
-- Gilt nur für Neuregistrierungen; laufende Testphasen (subscriptions.trial_end) bleiben unverändert.
update public.system_settings
   set value = jsonb_set(coalesce(value, '{}'::jsonb), '{days}', '7'::jsonb)
 where key = 'billing.trial';

-- Fallback ohne Einstellung ebenfalls 7 Tage
create or replace function private.start_trial()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cfg jsonb; v_plan uuid;
begin
  select value into v_cfg from public.system_settings where key = 'billing.trial';
  select id into v_plan from public.subscription_plans where key = coalesce(v_cfg ->> 'plan', 'business');
  if v_plan is null then return new; end if;
  insert into public.subscriptions (organization_id, plan_id, status, trial_end)
  values (new.id, v_plan, 'trialing', now() + make_interval(days => coalesce((v_cfg ->> 'days')::int, 7)))
  on conflict (organization_id) do nothing;
  return new;
end $$;

-- AGB geändert (Testphase 7 Tage): neue Fassung, damit Neuregistrierungen der aktuellen Fassung zustimmen.
-- Bestehende Einwilligungsnachweise bleiben unverändert.
insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'terms', 3, 'Allgemeine Geschäftsbedingungen', 'Siehe /agb (Stand 11.12.2026, Testphase 7 Tage), einschließlich Auftragsverarbeitungsvertrag unter /avv.', false, now())
on conflict do nothing;
