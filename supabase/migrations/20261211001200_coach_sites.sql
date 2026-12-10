-- Öffentliche Coach-Website (Erweiterung §22): Profilseite unter /coach/<slug> mit Veröffentlichungssteuerung.
-- * Inhalte pflegt das Team (organization.manage); öffentlich lesbar nur veröffentlichte Seiten über eine RPC.
-- * Keine Bewertungen/Testimonials-Funktion; Qualifikationen nur mit Bestätigung der Richtigkeit veröffentlichbar.
-- * Bilder (Profilbild, Logo) im öffentlichen Bucket site-assets, Upload nur durch Verwalter der Organisation.

create table public.coach_sites (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  published boolean not null default false,
  published_at timestamptz,
  headline text check (char_length(headline) <= 160),
  about text check (char_length(about) <= 6000),
  qualifications text[] not null default '{}' check (cardinality(qualifications) <= 20 and array_to_string(qualifications, '') !~ '[<>]'),
  qualifications_confirmed_at timestamptz,
  focus_areas text[] not null default '{}' check (cardinality(focus_areas) <= 12),
  languages text[] not null default '{}' check (cardinality(languages) <= 10),
  formats text[] not null default '{}' check (formats <@ array['online', 'in_person', 'hybrid']::text[]),
  location_text text check (char_length(location_text) <= 160),
  package_ids uuid[] not null default '{}' check (cardinality(package_ids) <= 12),
  show_prices boolean not null default true,
  show_application boolean not null default true,
  show_contact boolean not null default true,
  photo_path text check (photo_path ~ '^[0-9a-f-]{36}/[a-z]+-[0-9a-f-]{36}\.webp$'),
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  noindex boolean not null default false,
  imprint text check (char_length(imprint) <= 8000),
  privacy text check (char_length(privacy) <= 30000),
  updated_at timestamptz not null default now()
);
create trigger coach_sites_touch before update on public.coach_sites for each row execute function private.touch_updated_at();

create or replace function private.coach_sites_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Veröffentlichen nur mit Impressum (Anbieterkennzeichnung) und bestätigten Qualifikationsangaben
  if new.published and (coalesce(btrim(new.imprint), '') = '' or (cardinality(new.qualifications) > 0 and new.qualifications_confirmed_at is null)) then
    raise exception 'site_incomplete' using errcode = '22023';
  end if;
  if new.published and (tg_op = 'INSERT' or not old.published) then new.published_at := now(); end if;
  if exists (select 1 from unnest(new.package_ids) p where not exists (
      select 1 from public.coaching_packages k where k.id = p and k.organization_id = new.organization_id)) then
    raise exception 'package_mismatch' using errcode = '23514';
  end if;
  if new.photo_path is not null and split_part(new.photo_path, '/', 1) <> new.organization_id::text then
    raise exception 'path_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger coach_sites_guard before insert or update on public.coach_sites for each row execute function private.coach_sites_guard();

alter table public.coach_sites enable row level security;
create policy coach_sites_staff_select on public.coach_sites for select to authenticated using (private.is_org_staff(organization_id));
create policy coach_sites_insert on public.coach_sites for insert to authenticated with check (private.has_permission(organization_id, 'organization.manage'));
create policy coach_sites_update on public.coach_sites for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
grant select, insert, update on public.coach_sites to authenticated;

-- Öffentlicher Bucket für Website-Bilder (nur neu kodierte WebP-Dateien, max. 2 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 2097152, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy site_assets_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'site-assets' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
  and private.has_permission(((storage.foldername(name))[1])::uuid, 'organization.manage')
);
create policy site_assets_delete on storage.objects for delete to authenticated using (
  bucket_id = 'site-assets' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
  and private.has_permission(((storage.foldername(name))[1])::uuid, 'organization.manage')
);

-- Logo der Organisation (für Website/White-Label); Pfad im öffentlichen Bucket
alter table public.organizations drop constraint if exists organizations_logo_path_check;
alter table public.organizations add constraint organizations_logo_path_check
  check (logo_path is null or logo_path ~ '^[0-9a-f-]{36}/[a-z]+-[0-9a-f-]{36}\.webp$') not valid;

-- Öffentliche Daten einer veröffentlichten Seite (keine Kunden- oder Gesundheitsdaten)
create or replace function public.public_coach_site(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'slug', o.slug, 'name', o.name, 'accent_color', o.accent_color, 'logo_path', o.logo_path,
    'legal_name', o.legal_name, 'city', o.city, 'currency', o.currency, 'timezone', o.timezone,
    'headline', s.headline, 'about', s.about, 'qualifications', to_jsonb(s.qualifications), 'focus_areas', to_jsonb(s.focus_areas),
    'languages', to_jsonb(s.languages), 'formats', to_jsonb(s.formats), 'location_text', s.location_text, 'photo_path', s.photo_path,
    'show_prices', s.show_prices, 'show_contact', s.show_contact,
    'seo_title', s.seo_title, 'seo_description', s.seo_description, 'noindex', s.noindex,
    'imprint', s.imprint, 'privacy', s.privacy,
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'description', k.description, 'billing', k.billing,
        'price_cents', case when s.show_prices then k.price_cents end, 'currency', k.currency, 'duration_months', k.duration_months)
        order by array_position(s.package_ids, k.id))
      from public.coaching_packages k where k.id = any (s.package_ids) and k.organization_id = o.id and k.is_active and k.archived_at is null), '[]'::jsonb),
    'forms', case when s.show_application then coalesce((select jsonb_agg(jsonb_build_object('slug', f.slug, 'title', f.title, 'booking', f.booking_type_id is not null) order by f.created_at)
      from public.lead_forms f where f.organization_id = o.id and f.is_active), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.organizations o join public.coach_sites s on s.organization_id = o.id
  where o.slug = p_slug and o.status = 'active' and s.published;
$$;
grant execute on function public.public_coach_site(text) to anon, authenticated;

-- Kontaktformular der Website → Interessent (Quelle "website"), mit Missbrauchsschutz
create or replace function public.submit_site_contact(p_slug text, p_first_name text, p_last_name text, p_email text, p_phone text, p_message text, p_privacy_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid();
begin
  select o.id into v_org from public.organizations o join public.coach_sites s on s.organization_id = o.id and s.published and s.show_contact
  where o.slug = p_slug and o.status = 'active';
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not coalesce(p_privacy_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 80 or char_length(coalesce(p_last_name, '')) > 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_message)), 0) not between 1 and 3000 then raise exception 'invalid_message' using errcode = '22023'; end if;
  if (select count(*) from public.leads l where l.organization_id = v_org and l.email = lower(btrim(p_email)) and l.created_at > now() - interval '24 hours') >= 3
     or (select count(*) from public.leads l where l.organization_id = v_org and l.source = 'website' and l.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.leads (id, organization_id, status, first_name, last_name, email, phone, source, answers, privacy_consent_at)
  values (v_id, v_org, 'new', btrim(p_first_name), btrim(coalesce(p_last_name, '')), lower(btrim(p_email)), nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          'website', jsonb_build_object('message', btrim(p_message)), now());
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (v_org, v_id, 'system', 'site_contact');
end $$;
grant execute on function public.submit_site_contact(text, text, text, text, text, text, boolean) to anon, authenticated;
