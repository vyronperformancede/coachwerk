-- Coach-Marktplatz, Stufe 3: Steckbrief für „Coach finden“ (Konzept vom 11.12.2026).
-- * Steckbrief je Coach-Organisation: Foto, Kurzvorstellung, Schwerpunkte, Sprachen, Format, freie Plätze, optional ein Video (max. 1 Min.).
-- * Listung ab Tarif Professional (Funktion 'marketplace'), keine Vermittlungsgebühr.
-- * Jeder veröffentlichte Steckbrief wird vom Super-Admin geprüft; inhaltliche Änderungen gehen erneut in die Prüfung.
-- * Sichtbar nur für Selbst-Tracker mit Funktion 'coach_finder' (Premium), nicht für Coach-Konten,
--   und erst, wenn mindestens N Steckbriefe sichtbar sind (system_settings marketplace.min_listings, Standard 5).

update public.subscription_plans set features = array_append(features, 'marketplace')
where key in ('professional', 'business', 'enterprise') and audience = 'coach' and not ('marketplace' = any (features));

insert into public.system_settings (key, value) values ('marketplace.min_listings', '{"count": 5}'::jsonb)
on conflict (key) do nothing;

create table public.coach_listings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  published boolean not null default false,
  headline text check (char_length(headline) <= 120),
  bio text check (char_length(bio) <= 1500),
  focus_areas text[] not null default '{}' check (cardinality(focus_areas) <= 8 and array_to_string(focus_areas, '') !~ '[<>]'),
  languages text[] not null default '{}' check (cardinality(languages) <= 6 and array_to_string(languages, '') !~ '[<>]'),
  formats text[] not null default '{}' check (formats <@ array['online', 'in_person', 'hybrid']::text[]),
  location_text text check (char_length(location_text) <= 120),
  open_slots int not null default 0 check (open_slots between 0 and 500),
  photo_path text check (photo_path ~ '^[0-9a-f-]{36}/listing-[0-9a-f-]{36}\.webp$'),
  video_path text check (video_path ~ '^[0-9a-f-]{36}/video-[0-9a-f-]{36}\.(mp4|webm|mov)$'),
  review_status text not null default 'draft' check (review_status in ('draft', 'pending', 'approved', 'rejected')),
  review_note text check (char_length(review_note) <= 1000),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index coach_listings_review_idx on public.coach_listings (review_status, submitted_at);
create trigger coach_listings_touch before update on public.coach_listings for each row execute function private.touch_updated_at();

-- Prüf-Logik: Coaches können den Prüfstatus nicht selbst setzen; Inhaltsänderungen gehen zurück in die Prüfung.
create or replace function private.coach_listings_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_review boolean := coalesce(current_setting('coachwerk.listing_review', true), '') = 'on';
  v_changed boolean;
begin
  if (select kind from public.organizations where id = new.organization_id) is distinct from 'coach' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (new.photo_path is not null and split_part(new.photo_path, '/', 1) <> new.organization_id::text)
     or (new.video_path is not null and split_part(new.video_path, '/', 1) <> new.organization_id::text) then
    raise exception 'path_mismatch' using errcode = '23514';
  end if;
  if v_review and private.is_super_admin() then return new; end if;  -- nur über public.admin_review_listing

  if tg_op = 'INSERT' then
    new.review_status := 'draft'; new.review_note := null; new.reviewed_at := null; new.reviewed_by := null; new.submitted_at := null;
    v_changed := true;
  else
    new.review_status := old.review_status; new.review_note := old.review_note;
    new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by; new.submitted_at := old.submitted_at;
    v_changed := (new.headline, new.bio, new.focus_areas, new.languages, new.formats, new.location_text, new.photo_path, new.video_path)
      is distinct from (old.headline, old.bio, old.focus_areas, old.languages, old.formats, old.location_text, old.photo_path, old.video_path);
  end if;

  if new.published then
    if new.photo_path is null or coalesce(btrim(new.headline), '') = '' or coalesce(btrim(new.bio), '') = '' or cardinality(new.formats) = 0 then
      raise exception 'listing_incomplete' using errcode = '22023';
    end if;
    if not coalesce((private.org_entitlements(new.organization_id) -> 'features') ? 'marketplace', false) then
      raise exception 'plan_feature_missing' using errcode = '54000';
    end if;
    if v_changed or new.review_status in ('draft', 'rejected') then
      new.review_status := 'pending'; new.submitted_at := now(); new.review_note := null; new.reviewed_at := null; new.reviewed_by := null;
    end if;
  elsif v_changed and new.review_status <> 'draft' then
    new.review_status := 'draft'; new.reviewed_at := null; new.reviewed_by := null;
  end if;
  return new;
end $$;
create trigger coach_listings_guard before insert or update on public.coach_listings for each row execute function private.coach_listings_guard();

alter table public.coach_listings enable row level security;
create policy coach_listings_staff_select on public.coach_listings for select to authenticated
  using (private.is_org_staff(organization_id) or private.is_super_admin());
create policy coach_listings_insert on public.coach_listings for insert to authenticated
  with check (private.has_permission(organization_id, 'organization.manage'));
create policy coach_listings_update on public.coach_listings for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
grant select, insert, update on public.coach_listings to authenticated;

-- ---------------------------------------------------------------------
-- Sichtbarkeit
-- ---------------------------------------------------------------------
create or replace function private.listing_visible(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.coach_listings l join public.organizations o on o.id = l.organization_id
    where l.organization_id = p_org and l.published and l.review_status = 'approved' and l.open_slots > 0
      and o.kind = 'coach' and o.status = 'active'
      and coalesce((private.org_entitlements(o.id) -> 'features') ? 'marketplace', false)
  );
$$;

create or replace function private.marketplace_available()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.coach_listings l where private.listing_visible(l.organization_id))
    >= coalesce((select (value ->> 'count')::int from public.system_settings where key = 'marketplace.min_listings'), 5);
$$;

-- Darf der angemeldete Nutzer „Coach finden“ benutzen? (eigener persönlicher Bereich mit Premium-Funktion)
create or replace function private.can_use_coach_finder()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce((e -> 'features') ? 'coach_finder', false) and coalesce((e ->> 'active')::boolean, false)
    from (select private.org_entitlements(private.my_personal_org()) as e) x where private.my_personal_org() is not null), false);
$$;

create or replace function private.can_view_listing(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or private.is_org_staff(p_org)
    or (private.can_use_coach_finder() and private.marketplace_available() and private.listing_visible(p_org));
$$;
revoke all on function private.listing_visible(uuid), private.marketplace_available(), private.can_use_coach_finder(), private.can_view_listing(uuid) from public, anon;
grant execute on function private.listing_visible(uuid), private.marketplace_available(), private.can_use_coach_finder(), private.can_view_listing(uuid) to authenticated;

-- Status für die Nutzer-App: Menüpunkt erst zeigen, wenn genug Coaches sichtbar sind
create or replace function public.coach_finder_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('available', private.my_personal_org() is not null and private.marketplace_available(),
                            'entitled', private.can_use_coach_finder());
$$;
revoke all on function public.coach_finder_status() from public, anon;
grant execute on function public.coach_finder_status() to authenticated;

create or replace function private.listing_json(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('organizationId', o.id, 'name', o.name, 'city', o.city,
    'headline', l.headline, 'bio', l.bio, 'focusAreas', to_jsonb(l.focus_areas), 'languages', to_jsonb(l.languages),
    'formats', to_jsonb(l.formats), 'locationText', l.location_text, 'openSlots', l.open_slots,
    'photoPath', l.photo_path, 'videoPath', l.video_path)
  from public.coach_listings l join public.organizations o on o.id = l.organization_id
  where l.organization_id = p_org;
$$;
revoke all on function private.listing_json(uuid) from public, anon;

create or replace function public.coach_finder_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_use_coach_finder() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not private.marketplace_available() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(private.listing_json(l.organization_id) order by l.reviewed_at desc)
    from public.coach_listings l where private.listing_visible(l.organization_id)), '[]'::jsonb);
end $$;
revoke all on function public.coach_finder_list() from public, anon;
grant execute on function public.coach_finder_list() to authenticated;

create or replace function public.coach_finder_profile(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_view_listing(p_org) then return null; end if;
  return private.listing_json(p_org);
end $$;
revoke all on function public.coach_finder_profile(uuid) from public, anon;
grant execute on function public.coach_finder_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Prüfung durch den Super-Admin
-- ---------------------------------------------------------------------
create or replace function public.admin_review_listing(p_org uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not p_approve and coalesce(char_length(btrim(p_note)), 0) not between 1 and 1000 then
    raise exception 'note_required' using errcode = '22023';
  end if;
  select review_status into v_status from public.coach_listings where organization_id = p_org for update;
  if v_status is distinct from 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
  perform set_config('coachwerk.listing_review', 'on', true);
  update public.coach_listings set review_status = case when p_approve then 'approved' else 'rejected' end,
    review_note = nullif(left(btrim(coalesce(p_note, '')), 1000), ''), reviewed_at = now(), reviewed_by = (select auth.uid())
  where organization_id = p_org;
  perform set_config('coachwerk.listing_review', 'off', true);
  perform private.notify(m.user_id, p_org, 'system', case when p_approve then 'coach.listing_approved' else 'coach.listing_rejected' end,
                         '{}'::jsonb, '/app/steckbrief', 'listing:' || p_org || ':' || extract(epoch from now())::bigint)
  from public.organization_members m where m.organization_id = p_org and m.role = 'owner' and m.status = 'active';
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_org, (select auth.uid()), case when p_approve then 'listing.approved' else 'listing.rejected' end, 'organization', p_org, '{}'::jsonb);
end $$;
revoke all on function public.admin_review_listing(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_listing(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- Video im privaten Bucket (max. 50 MB, Wiedergabe über signierte URL nach Sichtbarkeitsprüfung)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-media', 'listing-media', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy listing_media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'listing-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
  and private.has_permission(((storage.foldername(name))[1])::uuid, 'organization.manage')
);
create policy listing_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'listing-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
  and private.has_permission(((storage.foldername(name))[1])::uuid, 'organization.manage')
);
create policy listing_media_select on storage.objects for select to authenticated using (
  bucket_id = 'listing-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
  and private.can_view_listing(((storage.foldername(name))[1])::uuid)
);

-- Übersicht für die Prüfung (nur Super-Admin): offene und zuletzt geprüfte Steckbriefe, Anzahl sichtbarer Coaches
create or replace function public.admin_list_listings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'visible', (select count(*) from public.coach_listings l where private.listing_visible(l.organization_id)),
    'min', coalesce((select (value ->> 'count')::int from public.system_settings where key = 'marketplace.min_listings'), 5),
    'pending', coalesce((select jsonb_agg(private.listing_json(l.organization_id) || jsonb_build_object('slug', o.slug, 'submittedAt', l.submitted_at) order by l.submitted_at)
      from public.coach_listings l join public.organizations o on o.id = l.organization_id where l.review_status = 'pending'), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x.j order by x.reviewed_at desc) from (
      select private.listing_json(l.organization_id) || jsonb_build_object('slug', o.slug, 'status', l.review_status, 'reviewedAt', l.reviewed_at, 'note', l.review_note) as j, l.reviewed_at
      from public.coach_listings l join public.organizations o on o.id = l.organization_id
      where l.review_status in ('approved', 'rejected') order by l.reviewed_at desc nulls last limit 30) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_list_listings() from public, anon;
grant execute on function public.admin_list_listings() to authenticated;
