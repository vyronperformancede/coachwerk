-- Marktplatz Stufe 6: Rechtstexte für Selbst-Tracker (Verbraucher)
-- Nutzungsbedingungen (/nutzungsbedingungen) als eigene Dokumentart; Datenschutzerklärung v3 (Selbst-Tracking, Coach finden).
-- Neue Selbst-Tracker stimmen bei der Registrierung den Nutzungsbedingungen statt den AGB zu.

alter table public.consent_documents drop constraint if exists consent_documents_kind_check;
alter table public.consent_documents add constraint consent_documents_kind_check
  check (kind in ('terms', 'consumer_terms', 'privacy', 'health_data', 'progress_photos', 'marketing_photos', 'ai_processing', 'vialwerk_link', 'custom'));

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'consumer_terms', 1, 'Nutzungsbedingungen für Selbst-Tracker', 'Siehe /nutzungsbedingungen (Stand 11.12.2026), Widerrufsbelehrung unter /widerruf.', false, now()),
  (null, 'privacy', 3, 'Datenschutzerklärung', 'Siehe /datenschutz (Stand 11.12.2026, ergänzt um Selbst-Tracking und Coach finden).', false, now())
on conflict do nothing;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_type text := new.raw_user_meta_data ->> 'account_type';
begin
  if v_type = 'self' and not private.self_tracking_enabled() then v_type := null; end if;
  if v_type is distinct from 'self' and v_type is distinct from 'coach' then v_type := null; end if;
  insert into public.profiles (id, full_name, locale, account_type, public_code)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' in ('en', 'tr') then new.raw_user_meta_data ->> 'locale' else 'de' end,
    v_type,
    private.generate_public_code()
  );
  if coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false) then
    insert into public.consent_records (user_id, organization_id, consent_document_id, granted, source)
    select new.id, null, d.id, true, 'signup'
    from public.consent_documents d
    where d.organization_id is null and d.published_at is not null
      -- Selbst-Tracker (Verbraucher) stimmen den Nutzungsbedingungen zu, alle anderen den AGB
      and d.kind in ('privacy', case when v_type = 'self' then 'consumer_terms' else 'terms' end)
      and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  end if;
  return new;
end $$;
