-- Türkisch als dritte Sprache (Oberfläche, E-Mails, Push).
-- Inline-Checks aus den Ursprungsmigrationen haben Postgres-Standardnamen (<tabelle>_locale_check).

alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles add constraint profiles_locale_check check (locale in ('de', 'en', 'tr'));

alter table public.organizations drop constraint if exists organizations_locale_check;
alter table public.organizations add constraint organizations_locale_check check (locale in ('de', 'en', 'tr'));

alter table public.email_outbox drop constraint if exists email_outbox_locale_check;
alter table public.email_outbox add constraint email_outbox_locale_check check (locale is null or locale in ('de', 'en', 'tr'));

-- Registrierung: Sprache aus den Metadaten übernehmen (de/en/tr), sonst Deutsch.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' in ('en', 'tr') then new.raw_user_meta_data ->> 'locale' else 'de' end
  );
  if coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false) then
    insert into public.consent_records (user_id, organization_id, consent_document_id, granted, source)
    select new.id, null, d.id, true, 'signup'
    from public.consent_documents d
    where d.organization_id is null and d.kind in ('terms', 'privacy') and d.published_at is not null
      and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  end if;
  return new;
end $$;
