-- Erfolgsgeschichten als Social-Media-Beitrag ("Erfolgspost").
--  * Der Coach bittet einen Kunden um die Freigabe (Benachrichtigung in der Kunden-App).
--  * Der Kunde wählt selbst, WAS gezeigt werden darf (Fotos, Gewichtsverlauf, Kraft-Bestwerte,
--    Trainingszahlen, eigenes Zitat) und wie sein Name erscheint, und willigt ausdrücklich in die
--    Veröffentlichung in den sozialen Medien des Coaches ein. Fotos zusätzlich nur, wenn das einzelne
--    Fortschrittsbild die Veröffentlichungs-Erlaubnis trägt (progress_photos.publication_consent_at).
--  * Widerruf jederzeit: die Freigabe wird gelöscht und der Coach benachrichtigt (bereits gepostete
--    Beiträge muss er entfernen). Der Coach kann Auswahl und Zitat NICHT ändern.
--  * Nur für Coaching-Organisationen, nicht für persönliche Arbeitsbereiche von Selbst-Trackern.
--  * Die Bilder werden bei jedem Abruf serverseitig erzeugt und nicht gespeichert.

create table public.client_social_consents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null unique references public.clients (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'granted')),
  allow_photos boolean not null default false,
  allow_weight boolean not null default false,
  allow_strength boolean not null default false,
  allow_training boolean not null default false,
  quote text check (quote is null or (char_length(btrim(quote)) between 3 and 280 and quote !~ '[<>]')),
  name_mode text check (name_mode in ('first_initial', 'first', 'anonymous')),
  display_name text check (char_length(display_name) <= 60),
  consent_at timestamptz,
  requested_at timestamptz,
  requested_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'requested' or (consent_at is not null and name_mode is not null))
);
create index client_social_consents_org_idx on public.client_social_consents (organization_id, status);
create trigger client_social_consents_touch before update on public.client_social_consents for each row execute function private.touch_updated_at();

alter table public.client_social_consents enable row level security;
-- Lesen: der Kunde selbst und Teammitglieder mit Zugriff auf den Kunden. Schreiben nur über die Funktionen unten.
create policy client_social_consents_read on public.client_social_consents for select to authenticated
  using (private.can_access_client(client_id));
grant select on public.client_social_consents to authenticated;

-- Benachrichtigt die anfragende Person bzw. (falls nicht mehr vorhanden) die Inhaber der Organisation
create or replace function private.notify_social_consent_team(p_row public.client_social_consents, p_type text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  for v_user in
    select p_row.requested_by where p_row.requested_by is not null
      and exists (select 1 from public.organization_members om where om.organization_id = p_row.organization_id
                  and om.user_id = p_row.requested_by and om.status = 'active' and om.role not in ('client', 'prospect'))
    union
    select om.user_id from public.organization_members om
     where om.organization_id = p_row.organization_id and om.status = 'active' and om.role = 'owner'
       and not exists (select 1 from public.organization_members r where r.organization_id = p_row.organization_id
                       and r.user_id = p_row.requested_by and r.status = 'active' and r.role not in ('client', 'prospect'))
  loop
    perform private.notify(v_user, p_row.organization_id, 'client', 'social_post.' || p_type, '{}'::jsonb,
      '/app/kunden/' || p_row.client_id::text || '/erfolgspost', 'social:' || p_row.client_id::text || ':' || p_type || ':' || extract(epoch from now())::bigint);
  end loop;
end $$;
revoke all on function private.notify_social_consent_team(public.client_social_consents, text) from public, anon, authenticated;

-- Coach bittet um die Freigabe (höchstens alle 7 Tage je Kunde eine Erinnerung)
create or replace function public.request_social_consent(p_client uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_row public.client_social_consents;
begin
  select * into v_client from public.clients where id = p_client;
  if v_client.id is null or not private.can_staff_client_perm(p_client, 'progress.view') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.organizations o where o.id = v_client.organization_id and o.kind = 'personal') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_client.user_id is null then raise exception 'no_account' using errcode = '22023'; end if;
  select * into v_row from public.client_social_consents where client_id = p_client;
  if v_row.id is not null and v_row.status = 'granted' then return 'exists'; end if;
  if v_row.id is not null and v_row.requested_at > now() - interval '7 days' then return 'recent'; end if;
  insert into public.client_social_consents (organization_id, client_id, status, requested_at, requested_by)
  values (v_client.organization_id, p_client, 'requested', now(), auth.uid())
  on conflict (client_id) do update set requested_at = excluded.requested_at, requested_by = excluded.requested_by;
  perform private.notify(v_client.user_id, v_client.organization_id, 'client', 'social_post.requested',
    '{}'::jsonb, '/kunde/erfolgspost', 'social:' || p_client::text || ':' || to_char(now(), 'YYYY-MM-DD'));
  return 'requested';
end $$;
revoke all on function public.request_social_consent(uuid) from public, anon;
grant execute on function public.request_social_consent(uuid) to authenticated;

-- Kunde erteilt (oder ändert) seine Freigabe
create or replace function public.grant_social_consent(
  p_client uuid, p_photos boolean, p_weight boolean, p_strength boolean, p_training boolean,
  p_quote text, p_name_mode text, p_consent boolean)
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
    quote, name_mode, display_name, consent_at)
  values (v_client.organization_id, p_client, 'granted', coalesce(p_photos, false), coalesce(p_weight, false), coalesce(p_strength, false),
    coalesce(p_training, false), v_quote, p_name_mode, v_name, now())
  on conflict (client_id) do update set status = 'granted', allow_photos = excluded.allow_photos, allow_weight = excluded.allow_weight,
    allow_strength = excluded.allow_strength, allow_training = excluded.allow_training, quote = excluded.quote,
    name_mode = excluded.name_mode, display_name = excluded.display_name, consent_at = excluded.consent_at
  returning * into v_row;
  perform private.notify_social_consent_team(v_row, 'granted');
end $$;
revoke all on function public.grant_social_consent(uuid, boolean, boolean, boolean, boolean, text, text, boolean) from public, anon;
grant execute on function public.grant_social_consent(uuid, boolean, boolean, boolean, boolean, text, text, boolean) to authenticated;

-- Kunde widerruft: Freigabe wird sofort gelöscht, der Coach wird benachrichtigt
create or replace function public.withdraw_social_consent(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_row public.client_social_consents;
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.client_social_consents where client_id = p_client returning * into v_row;
  if v_row.id is not null and v_row.status = 'granted' then
    perform private.notify_social_consent_team(v_row, 'withdrawn');
  end if;
end $$;
revoke all on function public.withdraw_social_consent(uuid) from public, anon;
grant execute on function public.withdraw_social_consent(uuid) to authenticated;
