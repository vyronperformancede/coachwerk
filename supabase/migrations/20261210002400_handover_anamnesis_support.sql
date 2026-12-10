-- Phase 33: Lücken schließen
-- 1. Kundenübergabe zwischen Coaches (clients.reassign)
-- 2. Digitaler Anamnesebogen (Onboarding des Kunden, Gesundheitsangaben nur freiwillig mit Einwilligung)
-- 3. Support-Tickets (Coach/Team ↔ Plattform-Support)

-- ---------------------------------------------------------------------
-- 1. Kundenübergabe
-- ---------------------------------------------------------------------
create or replace function public.reassign_client(p_client uuid, p_member uuid, p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_client public.clients; v_member public.organization_members;
begin
  select * into v_client from public.clients where id = p_client;
  if v_client.id is null or not private.has_permission(v_client.organization_id, 'clients.reassign') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_mode not in ('transfer', 'add', 'remove') then raise exception 'invalid_mode' using errcode = '22023'; end if;
  select * into v_member from public.organization_members where id = p_member and organization_id = v_client.organization_id;
  if v_member.id is null or v_member.role in ('client', 'prospect') then raise exception 'invalid_member' using errcode = '22023'; end if;
  if p_mode <> 'remove' and v_member.status <> 'active' then raise exception 'inactive_member' using errcode = '22023'; end if;

  if p_mode = 'remove' then
    delete from public.coach_client_assignments where client_id = p_client and member_id = p_member;
    if not exists (select 1 from public.coach_client_assignments where client_id = p_client and is_primary) then
      update public.coach_client_assignments set is_primary = true
      where id = (select id from public.coach_client_assignments where client_id = p_client order by created_at limit 1);
    end if;
  elsif p_mode = 'add' then
    insert into public.coach_client_assignments (organization_id, client_id, member_id, is_primary)
    values (v_client.organization_id, p_client, p_member,
            not exists (select 1 from public.coach_client_assignments where client_id = p_client and is_primary))
    on conflict (client_id, member_id) do nothing;
  else
    delete from public.coach_client_assignments where client_id = p_client and member_id <> p_member;
    insert into public.coach_client_assignments (organization_id, client_id, member_id, is_primary)
    values (v_client.organization_id, p_client, p_member, true)
    on conflict (client_id, member_id) do update set is_primary = true;
  end if;

  perform private.write_audit(v_client.organization_id, 'client.reassigned', 'client', p_client::text,
    jsonb_build_object('mode', p_mode, 'member', p_member));
  if p_mode <> 'remove' and v_member.user_id <> (select auth.uid()) then
    perform private.notify(v_member.user_id, v_client.organization_id, 'client', 'coach.client_assigned',
      jsonb_build_object('name', v_client.first_name), '/app/kunden/' || p_client::text, null);
  end if;
end $$;
revoke execute on function public.reassign_client(uuid, uuid, text) from public, anon;
grant execute on function public.reassign_client(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Anamnesebogen
-- ---------------------------------------------------------------------
create table public.onboarding_forms (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default true,
  intro text check (char_length(intro) <= 2000),
  ask_restrictions boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger onboarding_forms_touch before update on public.onboarding_forms for each row execute function private.touch_updated_at();
alter table public.onboarding_forms enable row level security;
create policy onboarding_forms_select on public.onboarding_forms for select to authenticated using (private.is_org_member(organization_id));
create policy onboarding_forms_write on public.onboarding_forms for all to authenticated
  using (private.has_permission(organization_id, 'organization.manage'))
  with check (private.has_permission(organization_id, 'organization.manage'));

create table public.onboarding_responses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null unique references public.clients (id) on delete cascade,
  goals text not null check (char_length(goals) between 1 and 2000),
  experience text not null check (experience in ('none', 'beginner', 'intermediate', 'advanced')),
  training_days smallint check (training_days between 0 and 7),
  available_times text check (char_length(available_times) <= 500),
  facilities text[] not null default '{}' check (facilities <@ array['gym', 'home', 'outdoor', 'studio', 'other']::text[]),
  equipment text check (char_length(equipment) <= 1000),
  nutrition_preferences text check (char_length(nutrition_preferences) <= 1000),
  -- Freiwillige gesundheitsbezogene Einschränkungen: nur mit ausdrücklicher Einwilligung (Art. 9 Abs. 2 lit. a DSGVO)
  restrictions text check (char_length(restrictions) <= 2000),
  health_consent_at timestamptz,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (restrictions is null or health_consent_at is not null)
);
create index onboarding_responses_org_idx on public.onboarding_responses (organization_id);
alter table public.onboarding_responses enable row level security;

create or replace function private.onboarding_response_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.organization_id := (select organization_id from public.clients where id = new.client_id);
    new.submitted_at := now();
  end if;
  -- Leeren der Angabe = Widerruf: Einwilligungszeitpunkt wird entfernt
  if new.restrictions is null or btrim(new.restrictions) = '' then
    new.restrictions := null;
    new.health_consent_at := null;
  end if;
  return new;
end $$;
create trigger onboarding_responses_defaults before insert or update on public.onboarding_responses
  for each row execute function private.onboarding_response_defaults();
create trigger onboarding_responses_touch before update on public.onboarding_responses for each row execute function private.touch_updated_at();
create trigger onboarding_responses_protect before update on public.onboarding_responses for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'submitted_at');

-- Lesen: Kunde selbst und Team mit Kundenzugriff. Schreiben/Löschen: nur der Kunde selbst.
create policy onboarding_responses_select on public.onboarding_responses for select to authenticated using (private.can_access_client(client_id));
create policy onboarding_responses_insert on public.onboarding_responses for insert to authenticated with check (private.is_own_client(client_id));
create policy onboarding_responses_update on public.onboarding_responses for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy onboarding_responses_delete on public.onboarding_responses for delete to authenticated using (private.is_own_client(client_id));

-- ---------------------------------------------------------------------
-- 3. Support-Tickets
-- ---------------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete set null,
  created_by uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('question', 'bug', 'feature', 'feedback', 'billing', 'privacy')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting', 'resolved', 'closed')),
  subject text not null check (char_length(subject) between 3 and 150),
  last_reply_at timestamptz not null default now(),
  last_reply_by_staff boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets (created_by, last_reply_at desc);
create index support_tickets_status_idx on public.support_tickets (status, priority, last_reply_at desc);
create trigger support_tickets_touch before update on public.support_tickets for each row execute function private.touch_updated_at();
create trigger support_tickets_protect before update on public.support_tickets for each row
  execute function private.protect_columns('id', 'organization_id', 'created_by', 'category', 'subject', 'created_at', 'last_reply_at', 'last_reply_by_staff');

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
create policy support_tickets_select on public.support_tickets for select to authenticated
  using (created_by = (select auth.uid()) or private.is_super_admin());
-- Status/Priorität ändert nur der Plattform-Support (übrige Spalten geschützt)
create policy support_tickets_admin_update on public.support_tickets for update to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());
create policy support_messages_select on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and (t.created_by = (select auth.uid()) or private.is_super_admin())));

create or replace function public.create_support_ticket(p_org uuid, p_category text, p_priority text, p_subject text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_org is not null and not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_priority not in ('low', 'normal', 'high') then raise exception 'invalid_priority' using errcode = '22023'; end if;
  if (select count(*) from public.support_tickets where created_by = v_uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.support_tickets (id, organization_id, created_by, category, priority, subject)
  values (v_id, p_org, v_uid, p_category, p_priority, btrim(p_subject));
  insert into public.support_messages (ticket_id, author_id, is_staff, body) values (v_id, v_uid, false, btrim(p_body));
  return v_id;
end $$;

-- Antwort durch Ersteller oder Plattform-Support. Gibt zurück, ob der Ersteller benachrichtigt werden soll.
create or replace function public.reply_support_ticket(p_ticket uuid, p_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_t public.support_tickets; v_uid uuid := (select auth.uid()); v_staff boolean;
begin
  select * into v_t from public.support_tickets where id = p_ticket for update;
  if v_t.id is null or v_uid is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_staff := v_t.created_by <> v_uid and private.is_super_admin();
  if not v_staff and v_t.created_by <> v_uid then raise exception 'forbidden' using errcode = '42501'; end if;
  if not v_staff and v_t.status = 'closed' then raise exception 'ticket_closed' using errcode = '22023'; end if;
  if (select count(*) from public.support_messages where author_id = v_uid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.support_messages (ticket_id, author_id, is_staff, body) values (p_ticket, v_uid, v_staff, btrim(p_body));
  update public.support_tickets set
    last_reply_at = now(), last_reply_by_staff = v_staff,
    status = case when v_staff then (case when status in ('open', 'in_progress') then 'waiting' else status end)
                  else (case when status in ('waiting', 'resolved') then 'open' else status end) end
  where id = p_ticket;
  if v_staff then
    perform private.notify(v_t.created_by, v_t.organization_id, 'system', 'support.reply', '{}'::jsonb, '/app/support/' || p_ticket::text, null);
  end if;
  return v_staff;
end $$;

revoke execute on function public.create_support_ticket(uuid, text, text, text, text) from public, anon;
revoke execute on function public.reply_support_ticket(uuid, text) from public, anon;
grant execute on function public.create_support_ticket(uuid, text, text, text, text) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text) to authenticated;

-- Aufbewahrung: geschlossene Tickets nach Frist löschen (Standard 365 Tage, Teil von privacy.retention)
update public.system_settings set value = value || '{"support_tickets_closed": 365}'::jsonb
where key = 'privacy.retention' and not (value ? 'support_tickets_closed');

create or replace function public.run_retention_support()
returns int language plpgsql security definer set search_path = '' as $$
declare d int; n int;
begin
  select coalesce((value ->> 'support_tickets_closed')::int, 365) into d from public.system_settings where key = 'privacy.retention';
  delete from public.support_tickets where status = 'closed' and updated_at < now() - make_interval(days => coalesce(d, 365));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.run_retention_support() from public, anon, authenticated;
grant execute on function public.run_retention_support() to service_role;
