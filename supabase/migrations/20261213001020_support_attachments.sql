-- Dateianhänge an Support-Tickets (Screenshots und PDFs, z. B. für Fehlermeldungen oder Rechnungsfragen).
-- * Eigener privater Bucket 'support-files' (Pfad <ticket>/<id>.<ext>), Abruf nur über kurzlebige Signed URLs.
-- * Anhängen darf nur, wer die Nachricht gerade selbst geschrieben hat (Ersteller des Tickets bzw. Plattform-Support);
--   sehen dürfen die Anhänge genau die Personen, die das Ticket sehen.
-- * Typprüfung (Magic Bytes) und Neukodierung von Bildern (entfernt EXIF/Standort) übernimmt der Server vor 'ready'.
-- * Wird ein Ticket gelöscht (Aufbewahrungsfrist, Konto gelöscht), räumt der Systemjob die Dateien ab.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support-files', 'support-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.support_attachments (
  id uuid primary key,  -- vom Server vorab erzeugt (kein INSERT … RETURNING nötig)
  ticket_id uuid references public.support_tickets (id) on delete set null,
  message_id uuid references public.support_messages (id) on delete set null,
  uploaded_by uuid references auth.users (id) on delete set null,
  file_name text not null check (char_length(file_name) between 1 and 200),
  path text not null unique check (char_length(path) <= 200),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 10485760),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  check (ticket_id is null or path like ticket_id::text || '/' || id::text || '.%')
);
create index support_attachments_message_idx on public.support_attachments (message_id, created_at) where message_id is not null;
create index support_attachments_ticket_idx on public.support_attachments (ticket_id) where ticket_id is not null;
create index support_attachments_cleanup_idx on public.support_attachments (created_at) where ticket_id is null or status = 'pending';
create trigger support_attachments_protect before update on public.support_attachments for each row
  execute function private.protect_columns('id', 'ticket_id', 'message_id', 'uploaded_by', 'file_name', 'path', 'mime_type', 'size_bytes', 'created_at');

-- Höchstens 5 Anhänge je Nachricht und 30 je Person und Stunde
create or replace function private.support_attachment_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.support_attachments a where a.message_id = new.message_id) >= 5 then
    raise exception 'too_many_attachments' using errcode = '54000';
  end if;
  if (select count(*) from public.support_attachments a where a.uploaded_by = new.uploaded_by and a.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger support_attachments_guard before insert on public.support_attachments for each row
  execute function private.support_attachment_guard();

create or replace function private.can_see_support_ticket(p_ticket uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.support_tickets t where t.id = p_ticket and (t.created_by = (select auth.uid()) or private.is_super_admin()));
$$;

alter table public.support_attachments enable row level security;
create policy support_attachments_select on public.support_attachments for select to authenticated
  using (ticket_id is not null and private.can_see_support_ticket(ticket_id));
-- Anhängen nur an die eigene, frische Nachricht (10 Minuten) eines sichtbaren Tickets
create policy support_attachments_insert on public.support_attachments for insert to authenticated with check (
  uploaded_by = (select auth.uid()) and status = 'pending'
  and exists (select 1 from public.support_messages m
              where m.id = message_id and m.ticket_id = support_attachments.ticket_id and m.author_id = (select auth.uid())
                and m.created_at > now() - interval '10 minutes')
  and private.can_see_support_ticket(ticket_id)
);
create policy support_attachments_update on public.support_attachments for update to authenticated
  using (uploaded_by = (select auth.uid())) with check (uploaded_by = (select auth.uid()));
-- Abgebrochenen Upload wieder entfernen (nur eigene, noch nicht fertige Dateien)
create policy support_attachments_delete on public.support_attachments for delete to authenticated
  using (uploaded_by = (select auth.uid()) and status = 'pending');
grant select, insert, update, delete on public.support_attachments to authenticated;

create policy support_files_read on storage.objects for select to authenticated using (
  bucket_id = 'support-files'
  and exists (select 1 from public.support_attachments a
              where a.path = storage.objects.name and a.ticket_id is not null and private.can_see_support_ticket(a.ticket_id))
);
create policy support_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'support-files'
  and exists (select 1 from public.support_attachments a
              where a.path = storage.objects.name and a.uploaded_by = (select auth.uid()) and a.status = 'pending')
);
create policy support_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'support-files'
  and exists (select 1 from public.support_attachments a
              where a.path = storage.objects.name and a.uploaded_by = (select auth.uid()) and a.status = 'pending')
);

-- ---------------------------------------------------------------------
-- Ticket/Antwort mit vorab erzeugter Nachrichten-ID (für die Anhänge)
-- ---------------------------------------------------------------------
drop function public.create_support_ticket(uuid, text, text, text, text);
create function public.create_support_ticket(p_org uuid, p_category text, p_priority text, p_subject text, p_body text, p_message uuid default null)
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
  insert into public.support_messages (id, ticket_id, author_id, is_staff, body) values (coalesce(p_message, gen_random_uuid()), v_id, v_uid, false, btrim(p_body));
  return v_id;
end $$;

drop function public.reply_support_ticket(uuid, text);
create function public.reply_support_ticket(p_ticket uuid, p_body text, p_message uuid default null)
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
  insert into public.support_messages (id, ticket_id, author_id, is_staff, body) values (coalesce(p_message, gen_random_uuid()), p_ticket, v_uid, v_staff, btrim(p_body));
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

revoke execute on function public.create_support_ticket(uuid, text, text, text, text, uuid) from public, anon;
revoke execute on function public.reply_support_ticket(uuid, text, uuid) from public, anon;
grant execute on function public.create_support_ticket(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text, uuid) to authenticated;

-- Systemjob: Anhänge gelöschter Tickets und nie fertiggestellte Uploads (älter als 1 Stunde) entfernen (nur Service-Role)
create or replace function public.claim_stale_support_attachments(p_limit int default 500)
returns table (path text) language plpgsql security definer set search_path = '' as $$
begin
  return query
  delete from public.support_attachments a
  where a.id in (select s.id from public.support_attachments s
                 where s.ticket_id is null or s.message_id is null or (s.status = 'pending' and s.created_at < now() - interval '1 hour')
                 limit greatest(1, least(coalesce(p_limit, 500), 1000)))
  returning a.path;
end $$;
revoke execute on function public.claim_stale_support_attachments(int) from public, anon, authenticated;
grant execute on function public.claim_stale_support_attachments(int) to service_role;

grant execute on all functions in schema private to authenticated;
