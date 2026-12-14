-- Demo-Zugang per Link (Präsentationen, Interessenten)
-- - demo_access_links: je Rolle (Coach, Kunde, Selbst-Tracker) ein widerrufbarer Link auf das Demo-Konto dieser Rolle.
--   Gespeichert wird nur der SHA-256-Hash des Tokens; der Link wird beim Erzeugen einmal angezeigt.
-- - Demo-Konten tragen app_metadata.demo = true (nur per Service-Role setzbar, steht im JWT).
-- - Schutz auf Datenbankebene: Demo-Sitzungen dürfen keine Wirkung nach außen erzeugen
--   (Mails, Webhooks/API-Schlüssel, Einladungen, Anfragen/Bewertungen an echte Coaches, Support, Datenschutz-Anträge,
--   öffentliche Coach-Seite/Steckbrief).

create table public.demo_access_links (
  id uuid primary key default gen_random_uuid(),
  -- Das Konto wird bei jeder Anmeldung neu bestimmt (Inhaber/Kundin der Demo-Organisation bzw. Selbst-Tracker im
  -- persönlichen Demo-Bereich). So bleiben Links nach dem Neuaufsetzen der Demo-Daten gültig.
  role text not null check (role in ('coach', 'client', 'self')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz,
  use_count int not null default 0
);
-- höchstens ein aktiver Link je Rolle
create unique index demo_access_links_active_role on public.demo_access_links (role) where revoked_at is null;

alter table public.demo_access_links enable row level security;
-- Nur Plattform-Admins sehen die Liste (ohne Token, nur Hash); Schreiben ausschließlich serverseitig per Service-Role
create policy demo_access_links_admin_read on public.demo_access_links for select to authenticated using (private.is_super_admin());
revoke insert, update, delete on public.demo_access_links from anon, authenticated;

-- ---------------------------------------------------------------------
-- Demo-Sitzung erkennen
-- ---------------------------------------------------------------------
create or replace function private.is_demo_session()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'demo')::boolean, false);
$$;
revoke all on function private.is_demo_session() from public, anon;
grant execute on function private.is_demo_session() to authenticated, service_role;

create or replace function private.block_demo_session()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_demo_session() then
    raise exception 'demo_readonly' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger demo_guard before insert or update on public.api_keys for each row execute function private.block_demo_session();
create trigger demo_guard before insert or update on public.webhook_endpoints for each row execute function private.block_demo_session();
create trigger demo_guard before insert on public.invitations for each row execute function private.block_demo_session();
create trigger demo_guard before insert on public.coach_requests for each row execute function private.block_demo_session();
create trigger demo_guard before insert or update on public.coach_reviews for each row execute function private.block_demo_session();
create trigger demo_guard before insert on public.support_tickets for each row execute function private.block_demo_session();
create trigger demo_guard before insert on public.support_messages for each row execute function private.block_demo_session();
create trigger demo_guard before insert on public.privacy_requests for each row execute function private.block_demo_session();
create trigger demo_guard before insert or update on public.coach_listings for each row execute function private.block_demo_session();
create trigger demo_guard before insert or update on public.coach_sites for each row execute function private.block_demo_session();

-- ---------------------------------------------------------------------
-- Keine E-Mails aus Demo-Organisationen oder an Demo-Konten
-- (Name mit „zz“: läuft nach den übrigen Before-Insert-Triggern)
-- ---------------------------------------------------------------------
create or replace function private.email_outbox_demo_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.organization_id is not null and exists (select 1 from public.organizations o where o.id = new.organization_id and o.is_demo))
     or (new.to_user_id is not null and exists (
       select 1 from auth.users u where u.id = new.to_user_id and coalesce((u.raw_app_meta_data ->> 'demo')::boolean, false)))
  then
    new.status := 'cancelled';
  end if;
  return new;
end $$;
create trigger email_outbox_zz_demo before insert on public.email_outbox for each row execute function private.email_outbox_demo_guard();
