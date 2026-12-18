-- Runde 3, Paket R3b (Coach-Wachstum):
--  * Warteliste auf der Coach-Website: Interessenten tragen sich ein, landen als Interessent mit Status „waitlist“.
--  * Kunden werben Kunden: Coach legt Belohnung fest, Kunden bekommen automatisch einen eigenen Empfehlungscode
--    (bestehende Tabelle referral_codes), Empfehlungen landen als Interessent mit referral_code_id; Coach hakt
--    ausgegebene Belohnungen ab (leads.reward_given_at).
--  * Erfolgs-Galerie: Kunden mit Erfolgspost-Freigabe können zusätzlich die Anzeige auf der Website erlauben
--    (client_social_consents.allow_website). Die Galerie liest live, ein Widerruf entfernt den Eintrag sofort.
--    Keine Fotos, nur Name (wie freigegeben), Zitat und freigegebene Kennzahlen.

-- ---------- Website-Einstellungen ----------
alter table public.coach_sites
  add column waitlist_enabled boolean not null default false,
  add column waitlist_note text check (char_length(waitlist_note) <= 300 and waitlist_note !~ '[<>]'),
  add column show_success_gallery boolean not null default false;

-- ---------- Kunden werben Kunden: Programm je Organisation ----------
create table public.client_referral_programs (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default false,
  reward text check (char_length(btrim(reward)) between 3 and 200 and reward !~ '[<>]'),
  updated_at timestamptz not null default now(),
  check (not enabled or reward is not null)
);
create trigger client_referral_programs_touch before update on public.client_referral_programs for each row execute function private.touch_updated_at();
create trigger client_referral_programs_protect before update on public.client_referral_programs for each row
  execute function private.protect_columns('organization_id');
alter table public.client_referral_programs enable row level security;
create policy client_referral_programs_select on public.client_referral_programs for select to authenticated
  using (private.is_org_staff(organization_id));
create policy client_referral_programs_insert on public.client_referral_programs for insert to authenticated
  with check (private.has_permission(organization_id, 'leads.manage')
    and not exists (select 1 from public.organizations o where o.id = organization_id and o.kind = 'personal'));
create policy client_referral_programs_update on public.client_referral_programs for update to authenticated
  using (private.has_permission(organization_id, 'leads.manage')) with check (private.has_permission(organization_id, 'leads.manage'));
grant select, insert, update on public.client_referral_programs to authenticated;

alter table public.leads add column reward_given_at timestamptz;

-- Eigener Empfehlungscode des angemeldeten Kunden (wird bei Bedarf angelegt) samt Belohnung und Zählern
create or replace function public.my_client_referral(p_create boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_prog public.client_referral_programs; v_code public.referral_codes; v_base text; v_try text; v_slug text; v_site boolean;
begin
  select c.* into v_client from public.clients c
   join public.organizations o on o.id = c.organization_id and o.kind <> 'personal' and o.status = 'active'
   where c.user_id = auth.uid() and c.archived_at is null
   order by c.created_at limit 1;
  if v_client.id is null then return null; end if;
  select * into v_prog from public.client_referral_programs where organization_id = v_client.organization_id and enabled;
  if v_prog.organization_id is null then return null; end if;
  select * into v_code from public.referral_codes where organization_id = v_client.organization_id and client_id = v_client.id and is_active
   order by created_at limit 1;
  if v_code.id is null and not coalesce(p_create, true) then
    return jsonb_build_object('code', null, 'reward', v_prog.reward);
  end if;
  if v_code.id is null then
    v_base := left(regexp_replace(upper(coalesce(v_client.first_name, '')), '[^A-Z0-9]', '', 'g'), 10);
    if char_length(v_base) < 2 then v_base := 'FREUND'; end if;
    for i in 1..20 loop
      v_try := v_base || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 4));
      exit when not exists (select 1 from public.referral_codes r where r.organization_id = v_client.organization_id and r.code = v_try);
    end loop;
    insert into public.referral_codes (organization_id, code, label, client_id)
    values (v_client.organization_id, v_try, 'Kunden werben Kunden', v_client.id)
    returning * into v_code;
  end if;
  select o.slug, coalesce(s.published, false) into v_slug, v_site
    from public.organizations o left join public.coach_sites s on s.organization_id = o.id where o.id = v_client.organization_id;
  return jsonb_build_object(
    'code', v_code.code, 'reward', v_prog.reward, 'slug', v_slug, 'site', v_site,
    'invited', (select count(*) from public.leads l where l.referral_code_id = v_code.id),
    'won', (select count(*) from public.leads l where l.referral_code_id = v_code.id and (l.status = 'won' or l.converted_client_id is not null)),
    'rewarded', (select count(*) from public.leads l where l.referral_code_id = v_code.id and l.reward_given_at is not null)
  );
end $$;
revoke all on function public.my_client_referral(boolean) from public, anon;
grant execute on function public.my_client_referral(boolean) to authenticated;

-- ---------- Kontaktformular mit Empfehlungscode ----------
drop function if exists public.submit_site_contact(text, text, text, text, text, text, boolean);
create or replace function public.submit_site_contact(p_slug text, p_first_name text, p_last_name text, p_email text, p_phone text, p_message text, p_privacy_consent boolean, p_ref text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid(); v_ref uuid;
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
  select r.id into v_ref from public.referral_codes r where r.organization_id = v_org and r.is_active and r.code = upper(btrim(coalesce(p_ref, '')));
  insert into public.leads (id, organization_id, status, first_name, last_name, email, phone, source, referral_code_id, answers, privacy_consent_at)
  values (v_id, v_org, 'new', btrim(p_first_name), btrim(coalesce(p_last_name, '')), lower(btrim(p_email)), nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          'website', v_ref, jsonb_build_object('message', btrim(p_message)), now());
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (v_org, v_id, 'system', 'site_contact');
end $$;
grant execute on function public.submit_site_contact(text, text, text, text, text, text, boolean, text) to anon, authenticated;

-- ---------- Warteliste ----------
create or replace function public.submit_site_waitlist(p_slug text, p_first_name text, p_email text, p_goal text, p_privacy_consent boolean, p_ref text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid(); v_ref uuid;
begin
  select o.id into v_org from public.organizations o join public.coach_sites s on s.organization_id = o.id and s.published and s.waitlist_enabled
  where o.slug = p_slug and o.status = 'active';
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not coalesce(p_privacy_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if char_length(coalesce(p_goal, '')) > 500 then raise exception 'invalid_goal' using errcode = '22023'; end if;
  if exists (select 1 from public.leads l where l.organization_id = v_org and l.email = lower(btrim(p_email)) and l.status = 'waitlist') then
    raise exception 'already_listed' using errcode = '23505';
  end if;
  if (select count(*) from public.leads l where l.organization_id = v_org and l.source = 'waitlist' and l.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  select r.id into v_ref from public.referral_codes r where r.organization_id = v_org and r.is_active and r.code = upper(btrim(coalesce(p_ref, '')));
  insert into public.leads (id, organization_id, status, first_name, email, source, referral_code_id, answers, privacy_consent_at)
  values (v_id, v_org, 'waitlist', btrim(p_first_name), lower(btrim(p_email)), 'waitlist', v_ref,
          jsonb_strip_nulls(jsonb_build_object('goal', nullif(btrim(coalesce(p_goal, '')), ''))), now());
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (v_org, v_id, 'system', 'site_waitlist');
  -- Platz in der Warteliste
  return (select count(*) from public.leads l where l.organization_id = v_org and l.status = 'waitlist');
end $$;
revoke all on function public.submit_site_waitlist(text, text, text, text, boolean, text) from public;
grant execute on function public.submit_site_waitlist(text, text, text, text, boolean, text) to anon, authenticated;

-- ---------- Erfolgs-Galerie ----------
alter table public.client_social_consents add column allow_website boolean not null default false;

drop function if exists public.grant_social_consent(uuid, boolean, boolean, boolean, boolean, text, text, boolean);
create or replace function public.grant_social_consent(
  p_client uuid, p_photos boolean, p_weight boolean, p_strength boolean, p_training boolean,
  p_quote text, p_name_mode text, p_consent boolean, p_website boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_name text; v_quote text := nullif(btrim(coalesce(p_quote, '')), ''); v_row public.client_social_consents;
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_client from public.clients where id = p_client;
  if exists (select 1 from public.organizations o where o.id = v_client.organization_id and o.kind = 'personal') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not coalesce(p_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if p_name_mode not in ('first_initial', 'first', 'anonymous') then raise exception 'invalid_name_mode' using errcode = '22023'; end if;
  if v_quote is not null and (char_length(v_quote) not between 3 and 280 or v_quote ~ '[<>]') then
    raise exception 'invalid_quote' using errcode = '22023';
  end if;
  if not (coalesce(p_photos, false) or coalesce(p_weight, false) or coalesce(p_strength, false) or coalesce(p_training, false) or v_quote is not null) then
    raise exception 'nothing_selected' using errcode = '22023';
  end if;
  v_name := case p_name_mode
    when 'first' then left(btrim(v_client.first_name), 60)
    when 'first_initial' then left(btrim(v_client.first_name) || coalesce(' ' || nullif(left(btrim(v_client.last_name), 1), '') || '.', ''), 60)
    else null end;
  insert into public.client_social_consents as c (organization_id, client_id, status, allow_photos, allow_weight, allow_strength, allow_training,
    allow_website, quote, name_mode, display_name, consent_at)
  values (v_client.organization_id, p_client, 'granted', coalesce(p_photos, false), coalesce(p_weight, false), coalesce(p_strength, false),
    coalesce(p_training, false), coalesce(p_website, false), v_quote, p_name_mode, v_name, now())
  on conflict (client_id) do update set status = 'granted', allow_photos = excluded.allow_photos, allow_weight = excluded.allow_weight,
    allow_strength = excluded.allow_strength, allow_training = excluded.allow_training, allow_website = excluded.allow_website, quote = excluded.quote,
    name_mode = excluded.name_mode, display_name = excluded.display_name, consent_at = excluded.consent_at
  returning * into v_row;
  perform private.notify_social_consent_team(v_row, 'granted');
end $$;
revoke all on function public.grant_social_consent(uuid, boolean, boolean, boolean, boolean, text, text, boolean, boolean) from public, anon;
grant execute on function public.grant_social_consent(uuid, boolean, boolean, boolean, boolean, text, text, boolean, boolean) to authenticated;

-- Galerie-Einträge einer Organisation (nur Freigaben mit allow_website)
create or replace function private.success_gallery(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(e order by (e->>'at') desc), '[]'::jsonb) from (
    select jsonb_strip_nulls(jsonb_build_object(
      'name', k.display_name,
      'quote', k.quote,
      'kg', case when k.allow_weight then (
        select round(((array_agg(m.value order by m.measured_on desc))[1] - (array_agg(m.value order by m.measured_on))[1])::numeric, 1)
        from public.body_measurements m
        where m.client_id = c.id and m.metric_key = 'weight' and m.measured_on >= coalesce(c.coaching_start, (c.created_at at time zone 'Europe/Berlin')::date)
        having count(*) >= 2) end,
      'weeks', case when k.allow_training then greatest(1, (current_date - coalesce(c.coaching_start, (c.created_at at time zone 'Europe/Berlin')::date)) / 7) end,
      'workouts', case when k.allow_training then (select count(*) from public.workout_sessions w where w.client_id = c.id and w.status = 'completed') end,
      'at', k.consent_at
    )) as e
    from public.client_social_consents k
    join public.clients c on c.id = k.client_id and c.archived_at is null
    where k.organization_id = p_org and k.status = 'granted' and k.allow_website
    order by k.consent_at desc
    limit 12
  ) x;
$$;
revoke all on function private.success_gallery(uuid) from public, anon, authenticated;

-- Öffentliche Zusatzdaten der Coach-Website: Warteliste, Galerie, Hinweis auf Empfehlungsprogramm
create or replace function public.public_site_extras(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'waitlist', s.waitlist_enabled,
    'waitlist_note', case when s.waitlist_enabled then s.waitlist_note end,
    'waitlist_count', case when s.waitlist_enabled then (select count(*) from public.leads l where l.organization_id = o.id and l.status = 'waitlist') end,
    'gallery', case when s.show_success_gallery then private.success_gallery(o.id) else '[]'::jsonb end
  )
  from public.organizations o join public.coach_sites s on s.organization_id = o.id and s.published
  where o.slug = p_slug and o.status = 'active';
$$;
revoke all on function public.public_site_extras(text) from public;
grant execute on function public.public_site_extras(text) to anon, authenticated;

-- Vorschau der Galerie für das eigene Team
create or replace function public.success_gallery_preview(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return private.success_gallery(p_org);
end $$;
revoke all on function public.success_gallery_preview(uuid) from public;
grant execute on function public.success_gallery_preview(uuid) to authenticated;
