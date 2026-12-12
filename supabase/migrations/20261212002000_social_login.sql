-- =====================================================================
-- Anmeldung mit Google und Apple (Supabase Auth OAuth)
-- * Je Anbieter ein Schalter (feature_flags 'auth.oauth_google' / 'auth.oauth_apple', Standard aus).
-- * Neue Konten über Google/Apple bringen keine Einwilligungen, keine Kontoart und keinen Empfehlungscode mit
--   (OAuth kennt keine eigenen Metadaten). Sie schließen die Registrierung deshalb auf /registrieren/abschliessen
--   ab: Volljährigkeit, AGB/Nutzungsbedingungen + Datenschutz, Kontoart, Empfehlungscode.
-- * „Offen“ ist ein Konto, das keinen E-Mail-Zugang hat und noch keiner Registrierungs-Einwilligung zugestimmt hat.
--   Bestehende E-Mail-Konten, die später Google verknüpfen, sind nie offen.
-- =====================================================================

insert into public.feature_flags (key, description, enabled) values
  ('auth.oauth_google', 'Anmeldung und Registrierung mit Google anbieten (Anbieter vorher in Supabase einrichten)', false),
  ('auth.oauth_apple', 'Anmeldung und Registrierung mit Apple anbieten (Anbieter vorher in Supabase einrichten)', false)
on conflict (key) do nothing;

-- Aktive Anbieter (öffentlich: Anmeldeseite)
create or replace function public.oauth_providers_enabled()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(substr(f.key, 12) order by f.key desc), '{}')
  from public.feature_flags f
  where f.key in ('auth.oauth_google', 'auth.oauth_apple') and f.enabled;
$$;
revoke all on function public.oauth_providers_enabled() from public;
grant execute on function public.oauth_providers_enabled() to anon, authenticated;

create or replace function private.signup_pending(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_uid
      and not coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'email'
      and coalesce(u.raw_app_meta_data ->> 'provider', '') <> 'email'
  ) and not exists (
    select 1 from public.consent_records r where r.user_id = p_uid and r.source = 'signup'
  );
$$;

-- Muss die angemeldete Person die Registrierung noch abschließen?
create or replace function public.my_signup_pending()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and private.signup_pending(auth.uid());
$$;
revoke all on function public.my_signup_pending() from public, anon;
grant execute on function public.my_signup_pending() to authenticated;

-- Registrierung abschließen (nur einmal, nur für offene Konten)
create or replace function public.complete_social_signup(
  p_full_name text,
  p_account_type text,
  p_adult boolean,
  p_terms boolean,
  p_referral_code text default null,
  p_invited boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_type text := case when p_invited then null else p_account_type end;
  v_name text := left(btrim(coalesce(p_full_name, '')), 120);
  v_ref text := upper(btrim(coalesce(p_referral_code, '')));
  v_referrer uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.signup_pending(v_uid) then raise exception 'signup_not_pending' using errcode = 'P0001'; end if;
  if not coalesce(p_adult, false) then raise exception 'adult_confirmation_required' using errcode = 'P0001'; end if;
  if not coalesce(p_terms, false) then raise exception 'terms_required' using errcode = 'P0001'; end if;
  if v_name = '' then raise exception 'name_required' using errcode = 'P0001'; end if;

  if v_type = 'self' and not private.self_tracking_enabled() then v_type := 'coach'; end if;
  if not p_invited and v_type is distinct from 'self' then v_type := 'coach'; end if;

  update public.profiles
     set full_name = v_name,
         account_type = coalesce(account_type, v_type),
         is_adult_confirmed = true
   where id = v_uid;
  select account_type into v_type from public.profiles where id = v_uid;

  insert into public.consent_records (user_id, organization_id, consent_document_id, granted, source)
  select v_uid, null, d.id, true, 'signup'
  from public.consent_documents d
  where d.organization_id is null and d.published_at is not null
    and d.kind in ('privacy', case when v_type = 'self' then 'consumer_terms' else 'terms' end)
    and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  -- Ohne veröffentlichte Rechtstexte kann die Registrierung nicht abgeschlossen werden
  if not exists (select 1 from public.consent_records where user_id = v_uid and source = 'signup') then
    raise exception 'consent_documents_missing' using errcode = 'P0001';
  end if;

  -- Empfehlung: wie bei der E-Mail-Registrierung (nur vor der ersten eigenen Organisation)
  if not p_invited and v_ref ~ '^[A-HJ-NP-Z2-9]{8}$' and private.referral_enabled()
     and not exists (select 1 from public.organizations o where o.created_by = v_uid) then
    select user_id into v_referrer from public.platform_referral_codes where code = v_ref;
    if v_referrer is not null and v_referrer <> v_uid then
      insert into public.platform_referrals (referrer_user_id, referred_user_id) values (v_referrer, v_uid)
      on conflict (referred_user_id) do nothing;
    end if;
  end if;
end $$;
revoke all on function public.complete_social_signup(text, text, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.complete_social_signup(text, text, boolean, boolean, text, boolean) to authenticated;

-- Einladungen erst nach abgeschlossener Registrierung annehmen (Einwilligungen müssen vorliegen)
create or replace function private.block_pending_invitation_accept()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.accepted_by is not null and old.accepted_by is null and private.signup_pending(new.accepted_by) then
    raise exception 'signup_not_completed' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists invitations_signup_completed on public.invitations;
create trigger invitations_signup_completed before update on public.invitations
  for each row execute function private.block_pending_invitation_accept();

-- Organisation/persönlicher Bereich erst nach abgeschlossener Registrierung
create or replace function private.block_pending_org_create()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null and private.signup_pending(new.created_by) then
    raise exception 'signup_not_completed' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists organizations_signup_completed on public.organizations;
create trigger organizations_signup_completed before insert on public.organizations
  for each row execute function private.block_pending_org_create();
