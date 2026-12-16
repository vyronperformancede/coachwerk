-- Eigenes Coach-Branding in der Kunden-App (Business-Funktion „branding“)
-- 1. organizations: App-Name, App-Icon (quadratisch, PNG-Größen im öffentlichen Bucket site-assets), eigene Domain
-- 2. Eigene Domain: der Coach trägt sie ein; als bestätigt markiert nur das System (Vercel-Prüfung, service_role)
--    → custom_domain_verified_at ist geschützt und wird bei jeder Domainänderung zurückgesetzt
-- 3. Öffentliche Abfragen (anon): Branding nur, wenn die Organisation aktiv ist und „branding“ im Tarif hat;
--    Domain-Auflösung zusätzlich nur mit globalem Schalter module.custom_domains und bestätigter Domain

alter table public.organizations
  add column if not exists app_name text check (app_name is null or char_length(btrim(app_name)) between 2 and 30),
  add column if not exists app_icon_path text check (app_icon_path is null or app_icon_path ~ '^[0-9a-f-]{36}/appicon-[0-9a-f-]{36}$'),
  add column if not exists custom_domain extensions.citext,
  add column if not exists custom_domain_verified_at timestamptz;

alter table public.organizations drop constraint if exists organizations_custom_domain_check;
alter table public.organizations add constraint organizations_custom_domain_check check (
  custom_domain is null or (
    char_length(custom_domain) <= 253
    and custom_domain::text ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'
    -- eigene Plattform- und Hosting-Domains sind keine Coach-Domains
    and custom_domain::text !~ '(^|\.)(a-i-1\.de|vyronshop\.de|vercel\.app|vercel\.com|localhost)$'
  )
);
create unique index if not exists organizations_custom_domain_key on public.organizations (custom_domain) where custom_domain is not null;

-- Bestätigung nur durch Systemprozesse (protect_columns erlaubt service_role/security definer)
drop trigger if exists organizations_protect on public.organizations;
create trigger organizations_protect before update on public.organizations
  for each row execute function private.protect_columns('id', 'status', 'is_demo', 'created_by', 'slug', 'kind', 'custom_domain_verified_at');

-- Domain geändert → Bestätigung zurücksetzen (Name sortiert nach organizations_protect: BEFORE-Trigger laufen alphabetisch)
create or replace function private.organizations_reset_domain_verification()
returns trigger language plpgsql as $$
begin
  if new.custom_domain is distinct from old.custom_domain then new.custom_domain_verified_at := null; end if;
  return new;
end $$;
drop trigger if exists organizations_zz_domain_reset on public.organizations;
create trigger organizations_zz_domain_reset before update on public.organizations
  for each row execute function private.organizations_reset_domain_verification();

-- App-Icons als PNG (Startbildschirm-Icons für iOS/Android brauchen PNG)
update storage.buckets set allowed_mime_types = array['image/webp', 'image/png'] where id = 'site-assets';

insert into public.feature_flags (key, description, enabled) values
  ('module.custom_domains', 'Eigene Domain für Coach-Kunden-Apps (erst nach Einrichtung des Vercel-Tokens aktivieren)', false)
on conflict (key) do nothing;

create or replace function private.app_branding_json(o public.organizations)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'slug', o.slug, 'name', o.name, 'app_name', o.app_name, 'accent_color', o.accent_color,
    'logo_path', o.logo_path, 'app_icon_path', o.app_icon_path,
    'custom_domain', case when o.custom_domain_verified_at is not null
      and exists (select 1 from public.feature_flags ff where ff.key = 'module.custom_domains' and ff.enabled)
      then o.custom_domain::text end)
$$;

/** Branding einer Organisation für Kunden-App und Web-App-Manifest (öffentlich: dieselben Daten zeigt die Coach-Website). */
create or replace function public.app_branding(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.app_branding_json(o) from public.organizations o
  where o.id = p_org and o.status = 'active' and o.kind <> 'personal' and private.org_has_feature(o.id, 'branding')
$$;

/** Eigene Domain → Organisation (für den Proxy, auch vor der Anmeldung). */
create or replace function public.app_branding_for_host(p_host text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.app_branding_json(o) from public.organizations o
  where o.custom_domain = lower(btrim(p_host))::extensions.citext and o.custom_domain_verified_at is not null
    and o.status = 'active' and o.kind <> 'personal' and private.org_has_feature(o.id, 'branding')
    and exists (select 1 from public.feature_flags ff where ff.key = 'module.custom_domains' and ff.enabled)
$$;

/** Ist der Schalter für eigene Domains an? (für die Einstellungsseite) */
create or replace function public.custom_domains_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feature_flags where key = 'module.custom_domains' and enabled)
$$;

revoke execute on function private.app_branding_json(public.organizations) from public, anon, authenticated;
revoke execute on function private.organizations_reset_domain_verification() from public, anon, authenticated;
grant execute on function public.app_branding(uuid) to anon, authenticated;
grant execute on function public.app_branding_for_host(text) to anon, authenticated;
grant execute on function public.custom_domains_enabled() to authenticated;
