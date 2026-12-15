-- =====================================================================
-- Profilbilder für Kunden + Einführungstour beim ersten Login
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profilbild: Verweis auf eine private Datei (Zweck 'avatar') des Kunden
-- ---------------------------------------------------------------------
alter table public.clients add column avatar_file_id uuid references public.files (id) on delete set null;
create index clients_avatar_file_idx on public.clients (avatar_file_id) where avatar_file_id is not null;

-- Nur ein fertiges Profilbild desselben Kunden darf verknüpft werden (auch bei direktem Update durch das Team)
create or replace function private.client_avatar_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.avatar_file_id is not null and new.avatar_file_id is distinct from coalesce(old.avatar_file_id, '00000000-0000-0000-0000-000000000000'::uuid)
     and not exists (
       select 1 from public.files f
       where f.id = new.avatar_file_id and f.client_id = new.id and f.purpose = 'avatar' and f.status = 'ready'
     ) then
    raise exception 'avatar_invalid' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger clients_avatar_guard before update of avatar_file_id on public.clients
  for each row execute function private.client_avatar_guard();

-- Setzen/Entfernen: der Kunde selbst oder das Team mit clients.manage (Zugriff auf die Akte).
-- Gibt die bisherige Datei zurück, damit sie anschließend gelöscht werden kann.
create or replace function public.set_client_avatar(p_client uuid, p_file uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_old uuid;
begin
  if not (private.is_own_client(p_client) or private.can_staff_client_perm(p_client, 'clients.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select avatar_file_id into v_old from public.clients where id = p_client for update;
  update public.clients set avatar_file_id = p_file where id = p_client;
  return case when v_old is distinct from p_file then v_old end;
end $$;
revoke all on function public.set_client_avatar(uuid, uuid) from public, anon;
grant execute on function public.set_client_avatar(uuid, uuid) to authenticated;

-- Alte Profilbilder dürfen auch von der jeweils anderen Seite (Kunde bzw. Team) entfernt werden,
-- solange sie nicht mehr verknüpft sind.
create or replace function private.can_remove_avatar(p_client uuid, p_file uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (private.is_own_client(p_client) or private.can_staff_client_perm(p_client, 'clients.manage'))
     and not exists (select 1 from public.clients c where c.id = p_client and c.avatar_file_id = p_file);
$$;

create policy files_delete_avatar on public.files for delete to authenticated using (
  purpose = 'avatar' and client_id is not null and private.can_remove_avatar(client_id, id)
);
create policy client_files_delete_avatar on storage.objects for delete to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and f.purpose = 'avatar' and f.client_id is not null and private.can_remove_avatar(f.client_id, f.id)
  )
);

-- ---------------------------------------------------------------------
-- Einführungstour: welche Touren die Person gesehen oder übersprungen hat
-- ---------------------------------------------------------------------
alter table public.profiles add column tours_seen text[] not null default '{}'
  check (cardinality(tours_seen) <= 10 and tours_seen <@ array['coach', 'client', 'self']::text[]);

-- Bestandskonten: keine Tour aufdrängen (nur Konten, die ab jetzt neu angelegt werden, sehen sie automatisch)
update public.profiles set tours_seen = array['coach', 'client', 'self'] where created_at < now();

grant execute on all functions in schema private to authenticated;
