-- Phase 29: Kontaktformular der öffentlichen Website.
-- Einreichung nur per RPC (anon/authenticated) mit Validierung und Drosselung je E-Mail; Lesen/Bearbeiten nur Super-Admin.
create table public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  topic text not null check (topic in ('general', 'sales', 'support', 'privacy', 'feedback', 'feature')),
  message text not null check (char_length(btrim(message)) between 10 and 4000),
  consent_at timestamptz not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'done', 'spam')),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index contact_requests_created_idx on public.contact_requests (created_at desc);
create index contact_requests_email_idx on public.contact_requests (lower(email), created_at desc);
create trigger contact_requests_protect before update on public.contact_requests for each row
  execute function private.protect_columns('id', 'name', 'email', 'topic', 'message', 'consent_at', 'user_id', 'created_at');
alter table public.contact_requests enable row level security;
create policy contact_requests_admin_read on public.contact_requests for select to authenticated using (private.is_super_admin());
create policy contact_requests_admin_update on public.contact_requests for update to authenticated using (private.is_super_admin()) with check (private.is_super_admin());
grant select, update (status) on public.contact_requests to authenticated;

create or replace function public.submit_contact_request(p_name text, p_email text, p_topic text, p_message text, p_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(p_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  -- Drosselung je Adresse (die RPC ist mit dem öffentlichen Schlüssel direkt erreichbar)
  if (select count(*) from public.contact_requests where lower(email) = lower(btrim(p_email)) and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.contact_requests where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.contact_requests (name, email, topic, message, consent_at, user_id)
  values (btrim(p_name), lower(btrim(p_email)), p_topic, btrim(p_message), now(), (select auth.uid()));
end $$;
revoke execute on function public.submit_contact_request(text, text, text, text, boolean) from public;
grant execute on function public.submit_contact_request(text, text, text, text, boolean) to anon, authenticated;

-- Kennzahl für die Admin-Übersicht
create or replace function public.admin_open_contact_requests()
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select count(*) from public.contact_requests where status in ('new', 'in_progress'));
end $$;
revoke execute on function public.admin_open_contact_requests() from public, anon;
grant execute on function public.admin_open_contact_requests() to authenticated;
