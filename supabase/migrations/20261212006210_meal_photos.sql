-- Mahlzeitenfotos im Ernährungstagebuch
--  * Kunden und Selbst-Tracker fotografieren ihren Teller und ordnen das Foto einem Tag und einer Mahlzeit zu
--  * Das betreuende Team (Kundenzugriff) sieht die Fotos; Kommentare schreiben Team (nutrition.manage) und Kunde
--  * Dateien liegen privat im Bucket client-files (Zweck meal_photo), Abruf nur über kurzlebige Signed URLs
--  * Benachrichtigungen enthalten keine Inhalte (nur Übersetzungsschlüssel), Coach höchstens einmal je Kunde und Tag

create table public.meal_photos (
  id uuid primary key,  -- vom Server vorab erzeugt (kein INSERT … RETURNING nötig)
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  file_id uuid not null unique references public.files (id) on delete cascade,
  log_date date not null check (log_date between date '2000-01-01' and current_date + 1),
  slot public.meal_slot not null default 'other',
  note text check (char_length(note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  -- Zeitpunkt, zu dem das Team zuletzt kommentiert hat (für „noch ohne Kommentar“)
  coach_commented_at timestamptz,
  created_at timestamptz not null default now()
);
create index meal_photos_client_date_idx on public.meal_photos (client_id, log_date desc, created_at);
create trigger meal_photos_client_org before insert on public.meal_photos for each row execute function private.check_client_org();
create trigger meal_photos_protect before update on public.meal_photos for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'file_id', 'created_by', 'created_at');

create or replace function private.meal_photo_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- Nur der Kunde selbst, nur eigene, fertig geprüfte Bilddatei mit passendem Zweck
    if not private.is_own_client(new.client_id)
      or not exists (select 1 from public.files f where f.id = new.file_id and f.client_id = new.client_id
                     and f.purpose::text = 'meal_photo' and f.mime_type like 'image/%' and f.status = 'ready'
                     and f.uploaded_by = (select auth.uid())) then
      raise exception 'file_not_allowed' using errcode = '42501';
    end if;
    new.created_by := (select auth.uid());
    new.coach_commented_at := null;
    -- Betreuende Coaches informieren (höchstens einmal je Kunde und Tag)
    perform private.notify(m.user_id, new.organization_id, 'client', 'coach.meal_photo', '{}'::jsonb,
                           '/app/kunden/' || new.client_id || '/mahlzeitenfotos', 'meal-photo:' || new.client_id || ':' || new.log_date)
      from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
      where a.client_id = new.client_id;
    return new;
  end if;
  -- Änderungen: Kunde darf Notiz, Tag und Mahlzeit ändern; coach_commented_at setzt nur der Kommentar-Trigger
  if new.coach_commented_at is distinct from old.coach_commented_at and coalesce((select auth.role()), '') <> 'service_role'
     and pg_trigger_depth() <= 1 then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger meal_photos_guard before insert or update on public.meal_photos for each row execute function private.meal_photo_guard();

alter table public.meal_photos enable row level security;
create policy meal_photos_select on public.meal_photos for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy meal_photos_insert on public.meal_photos for insert to authenticated with check (private.is_own_client(client_id));
create policy meal_photos_update on public.meal_photos for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy meal_photos_delete on public.meal_photos for delete to authenticated using (private.is_own_client(client_id));
grant select, insert, update, delete on public.meal_photos to authenticated;

-- ---------------------------------------------------------------------
-- Kommentare (Coach ↔ Kunde) je Foto
-- ---------------------------------------------------------------------
create table public.meal_photo_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  photo_id uuid not null references public.meal_photos (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  is_staff boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index meal_photo_comments_photo_idx on public.meal_photo_comments (photo_id, created_at);
create index meal_photo_comments_client_idx on public.meal_photo_comments (client_id, created_at desc);
create trigger meal_photo_comments_protect before update on public.meal_photo_comments for each row
  execute function private.protect_columns('id', 'organization_id', 'client_id', 'photo_id', 'author_id', 'is_staff', 'created_at');

create or replace function private.meal_photo_comment_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_photo public.meal_photos;
begin
  select * into v_photo from public.meal_photos where id = new.photo_id;
  if v_photo.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  -- Organisation/Kunde immer vom Foto übernehmen
  new.organization_id := v_photo.organization_id;
  new.client_id := v_photo.client_id;
  new.author_id := (select auth.uid());
  if private.is_own_client(v_photo.client_id) then
    new.is_staff := false;
    perform private.notify(m.user_id, v_photo.organization_id, 'client', 'coach.meal_photo_reply', '{}'::jsonb,
                           '/app/kunden/' || v_photo.client_id || '/mahlzeitenfotos', 'meal-photo-reply:' || v_photo.id || ':' || extract(epoch from now())::bigint)
      from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
      where a.client_id = v_photo.client_id;
  elsif private.can_staff_client_perm(v_photo.client_id, 'nutrition.manage') then
    new.is_staff := true;
    update public.meal_photos set coach_commented_at = now() where id = v_photo.id;
    perform private.notify(c.user_id, c.organization_id, 'client', 'client.meal_photo_comment', '{}'::jsonb,
                           '/kunde/ernaehrung?date=' || v_photo.log_date, 'meal-photo-comment:' || v_photo.id || ':' || extract(epoch from now())::bigint)
      from public.clients c where c.id = v_photo.client_id and c.user_id is not null;
  else
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger meal_photo_comments_guard before insert on public.meal_photo_comments for each row execute function private.meal_photo_comment_guard();

alter table public.meal_photo_comments enable row level security;
create policy meal_photo_comments_select on public.meal_photo_comments for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy meal_photo_comments_insert on public.meal_photo_comments for insert to authenticated with check (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'nutrition.manage')
);
create policy meal_photo_comments_delete on public.meal_photo_comments for delete to authenticated using (author_id = (select auth.uid()));
grant select, insert, delete on public.meal_photo_comments to authenticated;

grant execute on all functions in schema private to authenticated;
