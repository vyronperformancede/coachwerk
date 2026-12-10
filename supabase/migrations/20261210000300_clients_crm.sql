-- =====================================================================
-- Kunden, Zuweisungen, Einladungen, Notizen, Gruppen, Aufgaben, Tags
-- =====================================================================

create type public.client_status as enum (
  'prospect', 'invited', 'onboarding', 'active', 'paused', 'cancelled', 'completed', 'archived'
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  client_number int not null,
  status public.client_status not null default 'invited',
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  email extensions.citext check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 40),
  avatar_path text,
  coaching_start date,
  coaching_end date,
  package_id uuid, -- FK wird in Vertragsmodul ergänzt
  goals text check (char_length(goals) <= 4000),
  training_experience text check (training_experience in ('none', 'beginner', 'intermediate', 'advanced', 'competitive')),
  tags text[] not null default '{}',
  custom_fields jsonb not null default '{}'::jsonb,
  follow_up_at date,
  last_activity_at timestamptz,
  archived_at timestamptz,
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, client_number),
  unique (organization_id, user_id),
  check (coaching_end is null or coaching_start is null or coaching_end >= coaching_start)
);
create index clients_org_status_idx on public.clients (organization_id, status);
create index clients_org_name_idx on public.clients (organization_id, lower(last_name), lower(first_name));
create index clients_user_idx on public.clients (user_id);
create index clients_org_end_idx on public.clients (organization_id, coaching_end) where coaching_end is not null;
create index clients_tags_idx on public.clients using gin (tags);
create unique index clients_org_email_uniq on public.clients (organization_id, email) where email is not null and archived_at is null;
create trigger clients_touch before update on public.clients for each row execute function private.touch_updated_at();

-- Fortlaufende Kundennummer pro Organisation (Advisory-Lock gegen Races)
create or replace function private.assign_client_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_number is null or new.client_number = 0 then
    perform pg_advisory_xact_lock(hashtextextended(new.organization_id::text, 42));
    select coalesce(max(client_number), 1000) + 1 into new.client_number
    from public.clients where organization_id = new.organization_id;
  end if;
  return new;
end $$;
create trigger clients_number before insert on public.clients for each row execute function private.assign_client_number();
alter table public.clients alter column client_number set default 0;

create table public.coach_client_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  member_id uuid not null references public.organization_members (id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (client_id, member_id)
);
create index cca_member_idx on public.coach_client_assignments (member_id);
create unique index cca_one_primary on public.coach_client_assignments (client_id) where is_primary;

-- Konsistenz: Zuweisung, Kunde und Mitglied müssen in derselben Organisation liegen.
create or replace function private.check_assignment_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id)
     or not exists (select 1 from public.organization_members m where m.id = new.member_id and m.organization_id = new.organization_id and m.role not in ('client', 'prospect')) then
    raise exception 'assignment_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger cca_org_check before insert or update on public.coach_client_assignments
  for each row execute function private.check_assignment_org();

-- ---------------------------------------------------------------------
-- Zugriffsfunktionen auf Kundenebene
-- ---------------------------------------------------------------------
create or replace function private.is_own_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    join public.organizations o on o.id = c.organization_id and o.status = 'active'
    where c.id = p_client and c.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_staff_access_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    where c.id = p_client and (
      private.has_permission(c.organization_id, 'clients.view_all')
      or (
        private.has_permission(c.organization_id, 'clients.view_assigned')
        and exists (
          select 1 from public.coach_client_assignments a
          join public.organization_members m on m.id = a.member_id
          where a.client_id = c.id and m.user_id = (select auth.uid()) and m.status = 'active'
        )
      )
    )
  );
$$;

create or replace function private.is_assigned_to_me(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.coach_client_assignments a
    join public.organization_members m on m.id = a.member_id
    where a.client_id = p_client and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create or replace function private.can_access_client(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_own_client(p_client) or private.can_staff_access_client(p_client);
$$;

-- Staff-Zugriff + zusätzliche Modulberechtigung
create or replace function private.can_staff_client_perm(p_client uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_staff_access_client(p_client)
     and private.has_permission((select organization_id from public.clients where id = p_client), p_permission);
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------
-- Notizen: intern (nur Team) vs. geteilt (auch Kunde)
-- ---------------------------------------------------------------------
create table public.client_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  visibility text not null default 'internal' check (visibility in ('internal', 'shared')),
  body text not null check (char_length(body) between 1 and 10000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_notes_client_idx on public.client_notes (client_id, created_at desc);
create trigger client_notes_touch before update on public.client_notes for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Kundengruppen
-- ---------------------------------------------------------------------
create table public.client_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  unique (organization_id, name)
);
create table public.client_group_members (
  group_id uuid not null references public.client_groups (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  primary key (group_id, client_id)
);
create index cgm_client_idx on public.client_group_members (client_id);

-- Benutzerdefinierte Felder
create table public.custom_field_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  entity text not null default 'client' check (entity in ('client', 'lead')),
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label text not null check (char_length(label) between 1 and 80),
  field_type text not null check (field_type in ('text', 'number', 'date', 'boolean', 'select')),
  options text[] not null default '{}',
  sort_order int not null default 0,
  unique (organization_id, entity, key)
);

-- ---------------------------------------------------------------------
-- Einladungen (Token nur als SHA-256-Hash gespeichert)
-- ---------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email extensions.citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null check (role <> 'owner'),
  client_id uuid references public.clients (id) on delete cascade,
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  check ((role = 'client') = (client_id is not null))
);
create index invitations_org_idx on public.invitations (organization_id, created_at desc);
create index invitations_open_idx on public.invitations (expires_at) where accepted_at is null and revoked_at is null;

-- Einladung annehmen: Token-Besitz + passende E-Mail + Volljährigkeit (Kunden).
create or replace function public.accept_invitation(p_token text, p_confirm_adult boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_inv from public.invitations
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if not found or v_inv.revoked_at is not null then raise exception 'invitation_invalid' using errcode = 'P0001'; end if;
  if v_inv.accepted_at is not null then raise exception 'invitation_used' using errcode = 'P0001'; end if;
  if v_inv.expires_at < now() then raise exception 'invitation_expired' using errcode = 'P0001'; end if;
  select email into v_email from auth.users where id = v_uid;
  if lower(v_email) <> lower(v_inv.email::text) then raise exception 'invitation_email_mismatch' using errcode = 'P0001'; end if;
  if v_inv.role = 'client' and not p_confirm_adult then raise exception 'adult_confirmation_required' using errcode = 'P0001'; end if;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_inv.organization_id, v_uid, v_inv.role)
  on conflict (organization_id, user_id) do update set status = 'active';

  if v_inv.role = 'client' then
    update public.clients set user_id = v_uid, status = case when status in ('invited', 'prospect') then 'onboarding' else status end
     where id = v_inv.client_id and organization_id = v_inv.organization_id;
    update public.profiles set is_adult_confirmed = true where id = v_uid;
  end if;

  update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  perform private.write_audit(v_inv.organization_id, 'invitation.accepted', 'invitation', v_inv.id::text, jsonb_build_object('role', v_inv.role));
  return v_inv.organization_id;
end $$;
revoke all on function public.accept_invitation from public, anon;
grant execute on function public.accept_invitation to authenticated;

-- ---------------------------------------------------------------------
-- Aufgaben & Wiedervorlagen
-- ---------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  assignee_user_id uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  audience text not null default 'team' check (audience in ('team', 'client')),
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 4000),
  due_at timestamptz,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  source_type text,
  source_id uuid,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (audience = 'team' or client_id is not null)
);
create index tasks_org_status_due_idx on public.tasks (organization_id, status, due_at);
create index tasks_assignee_idx on public.tasks (assignee_user_id, status);
create index tasks_client_idx on public.tasks (client_id);
create trigger tasks_touch before update on public.tasks for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.clients enable row level security;
alter table public.coach_client_assignments enable row level security;
alter table public.client_notes enable row level security;
alter table public.client_groups enable row level security;
alter table public.client_group_members enable row level security;
alter table public.custom_field_definitions enable row level security;
alter table public.invitations enable row level security;
alter table public.tasks enable row level security;

-- Hinweis: Policies auf clients selbst prüfen Spalten direkt (nicht per id-Lookup),
-- damit INSERT ... RETURNING für die gerade angelegte Zeile funktioniert.
create policy clients_select on public.clients for select to authenticated using (
  user_id = (select auth.uid())
  or private.has_permission(organization_id, 'clients.view_all')
  or (private.has_permission(organization_id, 'clients.view_assigned') and private.is_assigned_to_me(id))
);
create policy clients_insert on public.clients for insert to authenticated
  with check (private.has_permission(organization_id, 'clients.manage'));
create policy clients_update on public.clients for update to authenticated
  using (private.can_staff_client_perm(id, 'clients.manage'))
  with check (private.has_permission(organization_id, 'clients.manage'));
create policy clients_delete on public.clients for delete to authenticated
  using (private.has_permission(organization_id, 'clients.delete'));
-- Mass-Assignment-Schutz: diese Spalten setzt nur das System.
create trigger clients_protect before update on public.clients
  for each row execute function private.protect_columns('id', 'organization_id', 'user_id', 'client_number', 'is_demo', 'created_by');

create policy cca_select on public.coach_client_assignments for select to authenticated
  using (private.can_access_client(client_id));
create policy cca_write on public.coach_client_assignments for all to authenticated
  using (private.has_permission(organization_id, 'clients.reassign'))
  with check (private.has_permission(organization_id, 'clients.reassign'));
-- Coach mit clients.manage darf sich selbst einem neu angelegten Kunden zuweisen
create policy cca_self_assign on public.coach_client_assignments for insert to authenticated
  with check (
    private.has_permission(organization_id, 'clients.manage')
    and exists (select 1 from public.organization_members m where m.id = member_id and m.user_id = (select auth.uid()))
  );

create policy notes_select on public.client_notes for select to authenticated using (
  (visibility = 'internal' and private.can_staff_client_perm(client_id, 'clients.notes_internal'))
  or (visibility = 'shared' and private.can_access_client(client_id))
);
create policy notes_insert on public.client_notes for insert to authenticated with check (
  author_id = (select auth.uid())
  and private.can_staff_access_client(client_id)
  and (visibility = 'shared' or private.has_permission(organization_id, 'clients.notes_internal'))
  and exists (select 1 from public.clients c where c.id = client_id and c.organization_id = client_notes.organization_id)
);
create policy notes_update on public.client_notes for update to authenticated
  using (author_id = (select auth.uid()) and private.can_staff_access_client(client_id))
  with check (author_id = (select auth.uid()));
create policy notes_delete on public.client_notes for delete to authenticated
  using (author_id = (select auth.uid()) or private.has_org_role(organization_id, array['owner']::public.org_role[]));

create policy groups_select on public.client_groups for select to authenticated using (private.is_org_staff(organization_id));
create policy groups_write on public.client_groups for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage'))
  with check (private.has_permission(organization_id, 'clients.manage'));
create policy cgm_select on public.client_group_members for select to authenticated using (private.can_staff_access_client(client_id));
create policy cgm_write on public.client_group_members for all to authenticated
  using (private.can_staff_client_perm(client_id, 'clients.manage'))
  with check (
    private.can_staff_client_perm(client_id, 'clients.manage')
    and exists (select 1 from public.client_groups g where g.id = group_id and g.organization_id = client_group_members.organization_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.organization_id = client_group_members.organization_id)
  );

create policy cfd_select on public.custom_field_definitions for select to authenticated using (private.is_org_staff(organization_id));
create policy cfd_write on public.custom_field_definitions for all to authenticated
  using (private.has_permission(organization_id, 'organization.manage'))
  with check (private.has_permission(organization_id, 'organization.manage'));

-- Einladungen: nur Team mit passenden Rechten; Annahme läuft über accept_invitation().
create policy invitations_select on public.invitations for select to authenticated using (
  private.has_permission(organization_id, 'clients.manage') or private.has_permission(organization_id, 'team.manage')
);
create policy invitations_insert on public.invitations for insert to authenticated with check (
  invited_by = (select auth.uid()) and (
    (role = 'client' and private.has_permission(organization_id, 'clients.manage')
      and exists (select 1 from public.clients c where c.id = client_id and c.organization_id = invitations.organization_id))
    or (role <> 'client' and private.has_permission(organization_id, 'team.manage'))
  )
);
create policy invitations_revoke on public.invitations for update to authenticated
  using (private.has_permission(organization_id, 'clients.manage') or private.has_permission(organization_id, 'team.manage'))
  with check (private.has_permission(organization_id, 'clients.manage') or private.has_permission(organization_id, 'team.manage'));
create trigger invitations_protect before update on public.invitations
  for each row execute function private.protect_columns('id', 'token_hash', 'organization_id', 'email', 'role', 'client_id', 'accepted_at', 'accepted_by', 'invited_by');

create policy tasks_select on public.tasks for select to authenticated using (
  (private.is_org_staff(organization_id) and (client_id is null or private.can_staff_access_client(client_id)))
  or (audience = 'client' and private.is_own_client(client_id))
);
create policy tasks_insert on public.tasks for insert to authenticated with check (
  created_by = (select auth.uid()) and private.is_org_staff(organization_id)
  and (client_id is null or (private.can_staff_access_client(client_id)
    and exists (select 1 from public.clients c where c.id = client_id and c.organization_id = tasks.organization_id)))
);
create policy tasks_update_staff on public.tasks for update to authenticated
  using (private.is_org_staff(organization_id) and (client_id is null or private.can_staff_access_client(client_id)))
  with check (private.is_org_staff(organization_id));
-- Kunde darf eigene Aufgaben abhaken (Spaltenbeschränkung unten).
create policy tasks_update_client on public.tasks for update to authenticated
  using (audience = 'client' and private.is_own_client(client_id))
  with check (audience = 'client' and private.is_own_client(client_id));
create policy tasks_delete on public.tasks for delete to authenticated using (
  private.is_org_staff(organization_id) and (created_by = (select auth.uid()) or private.has_org_role(organization_id, array['owner']::public.org_role[]))
);
create trigger tasks_protect before update on public.tasks
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_by');

-- Kunden dürfen an eigenen Aufgaben nur Status/Erledigt-Zeitpunkt ändern.
create or replace function private.client_task_update_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not private.is_org_staff(old.organization_id) then
    if (to_jsonb(new) - array['status', 'completed_at', 'updated_at']) is distinct from (to_jsonb(old) - array['status', 'completed_at', 'updated_at'])
       or new.status not in ('open', 'done') then
      raise exception 'client_task_update_forbidden' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger tasks_client_guard before update on public.tasks
  for each row execute function private.client_task_update_guard();
