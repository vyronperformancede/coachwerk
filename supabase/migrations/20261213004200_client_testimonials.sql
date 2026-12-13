-- Erfolgsgeschichten (Kundenstimmen) für die Coach-Website.
--  * Der Coach bittet einen Kunden um eine Erfolgsgeschichte (Benachrichtigung in der Kunden-App).
--  * Der Kunde schreibt sie selbst, wählt, wie sein Name erscheint, und willigt ausdrücklich in die
--    Veröffentlichung auf der Coach-Website ein. Er kann sie jederzeit zurückziehen (Zeile wird gelöscht).
--  * Der Coach kann den Text NICHT ändern, nur veröffentlichen oder ausblenden (Echtheit, § 5 UWG).
--  * Öffentlich sind nur veröffentlichte Stimmen einer veröffentlichten Website, mit Anzeigename und Text –
--    keine Kunden-ID, keine Körper- oder Gesundheitswerte, keine Sterne/Durchschnittsbewertung.
--  * Nur für Coaching-Organisationen, nicht für persönliche Arbeitsbereiche von Selbst-Trackern.

create table public.client_testimonials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null unique references public.clients (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'pending', 'published', 'hidden')),
  body text check (body is null or (char_length(btrim(body)) between 20 and 1000 and body !~ '[<>]')),
  name_mode text check (name_mode in ('first_initial', 'first', 'anonymous')),
  display_name text check (char_length(display_name) <= 60),
  consent_at timestamptz,
  requested_at timestamptz,
  requested_by uuid references auth.users (id) on delete set null,
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'requested' or (body is not null and name_mode is not null and consent_at is not null and submitted_at is not null))
);
create index client_testimonials_org_idx on public.client_testimonials (organization_id, status, published_at desc);
create trigger client_testimonials_touch before update on public.client_testimonials for each row execute function private.touch_updated_at();

alter table public.client_testimonials enable row level security;
-- Lesen: der Kunde selbst und Teammitglieder mit Zugriff auf den Kunden bzw. mit Website-Recht.
-- Schreiben ausschließlich über die Funktionen unten.
create policy client_testimonials_read on public.client_testimonials for select to authenticated
  using (private.can_access_client(client_id) or private.has_permission(organization_id, 'organization.manage'));
grant select on public.client_testimonials to authenticated;

-- Coach bittet um eine Erfolgsgeschichte (höchstens alle 7 Tage je Kunde eine Erinnerung)
-- Kern: Bitte um eine Erfolgsgeschichte (ohne Rechteprüfung; auch für Automatisierungen)
create or replace function private.request_testimonial_core(p_client public.clients, p_by uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_row public.client_testimonials;
begin
  if exists (select 1 from public.organizations o where o.id = p_client.organization_id and o.kind = 'personal') then return 'personal'; end if;
  if p_client.user_id is null then return 'no_account'; end if;
  select * into v_row from public.client_testimonials where client_id = p_client.id;
  if v_row.id is not null and v_row.status <> 'requested' then return 'exists'; end if;
  if v_row.id is not null and v_row.requested_at > now() - interval '7 days' then return 'recent'; end if;
  insert into public.client_testimonials (organization_id, client_id, status, requested_at, requested_by)
  values (p_client.organization_id, p_client.id, 'requested', now(), p_by)
  on conflict (client_id) do update set requested_at = excluded.requested_at, requested_by = excluded.requested_by;
  perform private.notify(p_client.user_id, p_client.organization_id, 'client', 'testimonials.requested',
    '{}'::jsonb, '/kunde/erfolgsgeschichte', 'testimonial:' || p_client.id::text || ':' || to_char(now(), 'YYYY-MM-DD'));
  return 'requested';
end $$;
revoke all on function private.request_testimonial_core(public.clients, uuid) from public, anon, authenticated;

create or replace function public.request_testimonial(p_client uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_result text;
begin
  select * into v_client from public.clients where id = p_client;
  if v_client.id is null or not private.can_staff_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_result := private.request_testimonial_core(v_client, auth.uid());
  if v_result = 'personal' then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_result = 'no_account' then raise exception 'no_account' using errcode = '22023'; end if;
  return v_result;
end $$;
revoke all on function public.request_testimonial(uuid) from public, anon;
grant execute on function public.request_testimonial(uuid) to authenticated;

-- Kunde schreibt (oder ändert) seine Erfolgsgeschichte; jede Änderung muss neu freigegeben werden
create or replace function public.submit_testimonial(p_client uuid, p_body text, p_name_mode text, p_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_name text; v_body text := btrim(coalesce(p_body, ''));
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_client from public.clients where id = p_client;
  if exists (select 1 from public.organizations o where o.id = v_client.organization_id and o.kind = 'personal') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not coalesce(p_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if p_name_mode not in ('first_initial', 'first', 'anonymous') then raise exception 'invalid_name_mode' using errcode = '22023'; end if;
  if char_length(v_body) not between 20 and 1000 or v_body ~ '[<>]' then raise exception 'invalid_body' using errcode = '22023'; end if;
  v_name := case p_name_mode
    when 'first' then left(btrim(v_client.first_name), 60)
    when 'first_initial' then left(btrim(v_client.first_name) || coalesce(' ' || nullif(left(btrim(v_client.last_name), 1), '') || '.', ''), 60)
    else null end;
  insert into public.client_testimonials (organization_id, client_id, status, body, name_mode, display_name, consent_at, submitted_at)
  values (v_client.organization_id, p_client, 'pending', v_body, p_name_mode, v_name, now(), now())
  on conflict (client_id) do update set status = 'pending', body = excluded.body, name_mode = excluded.name_mode,
    display_name = excluded.display_name, consent_at = excluded.consent_at, submitted_at = excluded.submitted_at, published_at = null;
end $$;
revoke all on function public.submit_testimonial(uuid, text, text, boolean) from public, anon;
grant execute on function public.submit_testimonial(uuid, text, text, boolean) to authenticated;

-- Kunde zieht seine Erfolgsgeschichte zurück (Widerruf der Einwilligung): wird sofort gelöscht
create or replace function public.withdraw_testimonial(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_own_client(p_client) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.client_testimonials where client_id = p_client;
end $$;
revoke all on function public.withdraw_testimonial(uuid) from public, anon;
grant execute on function public.withdraw_testimonial(uuid) to authenticated;

-- Coach veröffentlicht oder blendet aus (Text bleibt unverändert)
create or replace function public.set_testimonial_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_row public.client_testimonials;
begin
  select * into v_row from public.client_testimonials where id = p_id;
  if v_row.id is null or not private.has_permission(v_row.organization_id, 'organization.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('published', 'hidden') or v_row.status = 'requested' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update public.client_testimonials
     set status = p_status, published_at = case when p_status = 'published' then coalesce(published_at, now()) else null end
   where id = p_id;
end $$;
revoke all on function public.set_testimonial_status(uuid, text) from public, anon;
grant execute on function public.set_testimonial_status(uuid, text) to authenticated;

-- Öffentliche Stimmen einer veröffentlichten Coach-Website (neueste zuerst, höchstens 12)
create or replace function public.public_coach_testimonials(p_slug text)
returns table (display_name text, body text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.display_name, t.body, t.published_at
  from public.client_testimonials t
  join public.organizations o on o.id = t.organization_id and o.status = 'active' and o.slug = p_slug
  join public.coach_sites s on s.organization_id = o.id and s.published
  where t.status = 'published'
  order by t.published_at desc
  limit 12;
$$;
revoke all on function public.public_coach_testimonials(text) from public;
grant execute on function public.public_coach_testimonials(text) to anon, authenticated;
