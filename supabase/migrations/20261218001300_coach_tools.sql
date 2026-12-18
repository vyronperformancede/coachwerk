-- Coach-Werkzeuge Teil 1: Fragen-Kiste (M12), Klienten-Gedächtnis (M13), Antwortzeit-Versprechen (M14).
-- Plan-Änderungen mit Begründung (M11) brauchen keine Tabelle: Versionen und Notiz gibt es schon.

-- ---------------------------------------------------------------------
-- M14 Antwortzeit-Versprechen
-- ---------------------------------------------------------------------
alter table public.messaging_settings add column reply_promise_hours smallint check (reply_promise_hours in (4, 8, 12, 24, 48));

-- Für Kunden lesbar (messaging_settings selbst ist nur für das Team sichtbar)
create or replace function public.reply_promise(p_org uuid)
returns int language sql stable security definer set search_path = '' as $$
  select s.reply_promise_hours::int from public.messaging_settings s
  where s.organization_id = p_org and private.is_org_member(p_org);
$$;
revoke all on function public.reply_promise(uuid) from public, anon;
grant execute on function public.reply_promise(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- M12 Fragen-Kiste: Kunde sammelt Fragen, Coach sieht sie als Agenda
-- ---------------------------------------------------------------------
create table public.client_questions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 500),
  topic text not null default 'other' check (topic in ('training', 'nutrition', 'progress', 'health', 'other')),
  status text not null default 'open' check (status in ('open', 'answered')),
  answer text check (char_length(answer) <= 1000),
  answered_at timestamptz,
  answered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_questions_client_idx on public.client_questions (client_id, status, created_at desc);
create index client_questions_org_idx on public.client_questions (organization_id, status);
create trigger client_questions_client_org before insert on public.client_questions for each row execute function private.check_client_org();
create trigger client_questions_touch before update on public.client_questions for each row execute function private.touch_updated_at();
create trigger client_questions_protect before update on public.client_questions
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

-- Kunde darf nur Text/Thema offener Fragen ändern; Antwort und Status setzt nur das Team
create or replace function private.client_questions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.client_questions q where q.client_id = new.client_id and q.status = 'open') >= 30 then
      raise exception 'question_limit' using errcode = '54000';
    end if;
    new.status := 'open'; new.answer := null; new.answered_at := null; new.answered_by := null;
    return new;
  end if;
  if private.is_own_client(new.client_id) and not private.is_org_staff(new.organization_id) then
    if old.status <> 'open' then raise exception 'question_closed' using errcode = '42501'; end if;
    new.status := old.status; new.answer := old.answer; new.answered_at := old.answered_at; new.answered_by := old.answered_by;
  else
    new.body := old.body; new.topic := old.topic;
    if new.status = 'answered' and old.status <> 'answered' then new.answered_at := now(); new.answered_by := (select auth.uid()); end if;
    if new.status = 'open' then new.answered_at := null; new.answered_by := null; end if;
  end if;
  return new;
end $$;
create trigger client_questions_guard before insert or update on public.client_questions for each row execute function private.client_questions_guard();

alter table public.client_questions enable row level security;
create policy client_questions_select on public.client_questions for select to authenticated
  using (private.is_own_client(client_id) or private.can_staff_access_client(client_id));
create policy client_questions_insert on public.client_questions for insert to authenticated
  with check (private.is_own_client(client_id));
create policy client_questions_update on public.client_questions for update to authenticated
  using (private.is_own_client(client_id) or private.can_staff_access_client(client_id))
  with check (private.is_own_client(client_id) or private.can_staff_access_client(client_id));
create policy client_questions_delete on public.client_questions for delete to authenticated
  using ((private.is_own_client(client_id) and status = 'open') or private.can_staff_access_client(client_id));
grant select, insert, update, delete on public.client_questions to authenticated;

-- Neue Frage: Benachrichtigung an die zuständigen Coaches (ohne Fragetext)
create or replace function private.client_question_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(a.user_id, new.organization_id, 'client', 'questions.new', '{}'::jsonb,
    '/app/kunden/' || new.client_id, 'question:' || new.client_id || ':' || to_char(now(), 'YYYY-MM-DD'))
  from (select m.user_id from public.coach_client_assignments cca join public.organization_members m on m.id = cca.member_id
        where cca.client_id = new.client_id and m.status = 'active') a;
  return new;
end $$;
create trigger client_questions_notify after insert on public.client_questions for each row execute function private.client_question_notify();

-- ---------------------------------------------------------------------
-- M13 Klienten-Gedächtnis: persönliche Infos nur fürs Team, optional mit Erinnerungsdatum
-- ---------------------------------------------------------------------
create table public.client_memories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 200),
  remind_on date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index client_memories_client_idx on public.client_memories (client_id, created_at desc);
create index client_memories_remind_idx on public.client_memories (organization_id, remind_on) where remind_on is not null;
create trigger client_memories_client_org before insert on public.client_memories for each row execute function private.check_client_org();
create trigger client_memories_protect before update on public.client_memories
  for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_by', 'created_at');

create or replace function private.client_memories_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.client_memories m where m.client_id = new.client_id) >= 50 then
    raise exception 'memory_limit' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger client_memories_limit before insert on public.client_memories for each row execute function private.client_memories_limit();

alter table public.client_memories enable row level security;
create policy client_memories_select on public.client_memories for select to authenticated using (private.can_staff_access_client(client_id));
create policy client_memories_insert on public.client_memories for insert to authenticated
  with check (private.can_staff_access_client(client_id) and created_by = (select auth.uid()));
create policy client_memories_update on public.client_memories for update to authenticated
  using (private.can_staff_access_client(client_id)) with check (private.can_staff_access_client(client_id));
create policy client_memories_delete on public.client_memories for delete to authenticated using (private.can_staff_access_client(client_id));
grant select, insert, update, delete on public.client_memories to authenticated;
