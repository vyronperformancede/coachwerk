-- Community: Mitglieder blockieren (App-Store-Richtlinie 1.2).
-- Wer blockiert, sieht Beiträge und Kommentare der blockierten Person nicht mehr.
-- Nur andere Kunden derselben Organisation sind blockierbar (nicht das Team, nicht man selbst).
create table public.community_blocks (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  blocked_name text not null check (char_length(btrim(blocked_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index community_blocks_user_idx on public.community_blocks (user_id, organization_id);

-- Community-Profile sind nur für die eigene Person lesbar, daher die Prüfung als security definer
create or replace function private.has_community_profile(p_org uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_profiles p where p.organization_id = p_org and p.user_id = p_user);
$$;

alter table public.community_blocks enable row level security;

create policy community_blocks_select on public.community_blocks for select to authenticated
  using (user_id = (select auth.uid()));
create policy community_blocks_insert on public.community_blocks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.my_client_id(organization_id) is not null
    and not private.is_org_staff_user(organization_id, blocked_id)
    and private.has_community_profile(organization_id, blocked_id)
  );
create policy community_blocks_delete on public.community_blocks for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.community_blocks to authenticated;
grant execute on function private.has_community_profile(uuid, uuid) to authenticated;
