-- Hilfs-RPCs für die Anwendung (liefern nur Daten des aufrufenden Nutzers).

-- Effektive Berechtigungen des aufrufenden Nutzers in einer Organisation.
create or replace function public.my_permissions(p_org uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.key order by p.key), '{}')
  from public.permissions p
  where private.has_permission(p_org, p.key);
$$;
revoke all on function public.my_permissions from public, anon;
grant execute on function public.my_permissions to authenticated;

-- Einladung vor Annahme anzeigen (nur Org-Name & Rolle, keine weiteren Daten).
create or replace function public.peek_invitation(p_token text)
returns table (organization_name text, role public.org_role, expired boolean, used boolean)
language sql stable security definer set search_path = '' as $$
  select o.name, i.role, i.expires_at < now(), i.accepted_at is not null or i.revoked_at is not null
  from public.invitations i join public.organizations o on o.id = i.organization_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;
revoke all on function public.peek_invitation from public;
grant execute on function public.peek_invitation to anon, authenticated;

-- Slug-Verfügbarkeit (ohne Offenlegung weiterer Daten)
create or replace function public.is_slug_available(p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.organizations where slug = lower(p_slug));
$$;
revoke all on function public.is_slug_available from public, anon;
grant execute on function public.is_slug_available to authenticated;

-- Dashboard-Kennzahlen (respektiert Zugriff über can_access_client)
create or replace function public.coach_dashboard_stats(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  with visible as (
    select c.* from public.clients c where c.organization_id = p_org and private.can_staff_access_client(c.id)
  )
  select jsonb_build_object(
    'active', count(*) filter (where status = 'active'),
    'new30', count(*) filter (where created_at >= now() - interval '30 days'),
    'inactive', count(*) filter (where status in ('paused')),
    'onboarding', count(*) filter (where status in ('invited', 'onboarding')),
    'ending30', count(*) filter (where status = 'active' and coaching_end between current_date and current_date + 30),
    'followUps', count(*) filter (where follow_up_at <= current_date and archived_at is null),
    'cancelled90', count(*) filter (where status = 'cancelled' and updated_at >= now() - interval '90 days')
  ) into r from visible;
  return r || jsonb_build_object(
    'openTasks', (select count(*) from public.tasks t where t.organization_id = p_org and t.status in ('open', 'in_progress') and t.audience = 'team'
                   and (t.assignee_user_id = (select auth.uid()) or t.assignee_user_id is null) and (t.client_id is null or private.can_staff_access_client(t.client_id))),
    'overdueTasks', (select count(*) from public.tasks t where t.organization_id = p_org and t.status in ('open', 'in_progress') and t.audience = 'team' and t.due_at < now()
                   and (t.assignee_user_id = (select auth.uid()) or t.assignee_user_id is null) and (t.client_id is null or private.can_staff_access_client(t.client_id)))
  );
end $$;
revoke all on function public.coach_dashboard_stats from public, anon;
grant execute on function public.coach_dashboard_stats to authenticated;

-- Audit-Eintrag für eigene Aktionen (z. B. Exporte). actor_id ist immer der Aufrufer.
create or replace function public.log_event(p_org uuid, p_action text, p_entity_type text, p_entity_id text default null, p_metadata jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_action !~ '^[a-z_]+\.[a-z_]+$' then raise exception 'invalid_action' using errcode = '22023'; end if;
  perform private.write_audit(p_org, p_action, p_entity_type, p_entity_id, p_metadata);
end $$;
revoke all on function public.log_event from public, anon;
grant execute on function public.log_event to authenticated;

-- Zusätzlicher FK für PostgREST-Embedding (Mitglied → Profil)
alter table public.organization_members
  add constraint organization_members_profile_fk foreign key (user_id) references public.profiles (id) on delete cascade;
