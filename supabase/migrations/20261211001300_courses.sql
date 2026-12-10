-- Erweiterung Paket 7c: On-Demand-Programme und Kurs-/Lernplattform (§12, §13)
-- Kurse/Programme mit Kapiteln und Lektionen (Text, Medien aus der Bibliothek, Quiz), zeitgesteuerte Freischaltung,
-- Voraussetzungen, Lernfortschritt, Abschluss. Kostenlose Kurse: Selbsteinschreibung. Kostenpflichtige Kurse laufen
-- ausschließlich über die bestehende Zahlungsarchitektur (coaching_payments; Stripe nur über Connect-Zahlungslinks).
-- Freischaltung erfolgt automatisch, sobald die Zahlung als bezahlt verbucht ist.

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null default 'course' check (kind in ('course', 'program')),
  title text not null check (char_length(title) between 1 and 160),
  summary text check (char_length(summary) <= 500),
  description text check (char_length(description) <= 8000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  access text not null default 'free' check (access in ('free', 'paid', 'invite')),
  price_cents int check (price_cents between 100 and 10000000),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  billing text not null default 'one_time' check (billing in ('one_time', 'monthly')),
  duration_days int check (duration_days between 1 and 3650),
  workout_program_id uuid references public.workout_programs (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (access <> 'paid' or price_cents is not null)
);
create index courses_org_idx on public.courses (organization_id, status, updated_at desc);
create trigger courses_touch before update on public.courses for each row execute function private.touch_updated_at();
create trigger courses_protect before update on public.courses for each row
  execute function private.protect_columns('id', 'organization_id', 'created_by', 'created_at');

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  position int not null default 0 check (position between 0 and 999),
  title text not null check (char_length(title) between 1 and 160),
  unlock_after_days int not null default 0 check (unlock_after_days between 0 and 3650),
  created_at timestamptz not null default now()
);
create index course_modules_course_idx on public.course_modules (course_id, position);

create table public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  module_id uuid not null references public.course_modules (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  position int not null default 0 check (position between 0 and 999),
  title text not null check (char_length(title) between 1 and 160),
  body text check (char_length(body) <= 50000),
  library_item_id uuid references public.library_items (id) on delete set null,
  prerequisite_lesson_id uuid references public.course_lessons (id) on delete set null,
  -- Quiz: [{question, options[]}]; die Lösungen liegen getrennt in course_quiz_keys (nur Team)
  quiz jsonb check (quiz is null or (jsonb_typeof(quiz) = 'array' and jsonb_array_length(quiz) between 1 and 30)),
  pass_percent int not null default 70 check (pass_percent between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (prerequisite_lesson_id is distinct from id)
);
create index course_lessons_module_idx on public.course_lessons (module_id, position);
create index course_lessons_course_idx on public.course_lessons (course_id);
create trigger course_lessons_touch before update on public.course_lessons for each row execute function private.touch_updated_at();

create table public.course_quiz_keys (
  lesson_id uuid primary key references public.course_lessons (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'array')
);

create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  source text not null check (source in ('free', 'manual', 'purchase')),
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  access_until timestamptz,
  completed_at timestamptz,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, client_id)
);
create index course_enrollments_client_idx on public.course_enrollments (client_id, status);
create trigger course_enrollments_touch before update on public.course_enrollments for each row execute function private.touch_updated_at();

create table public.course_progress (
  enrollment_id uuid not null references public.course_enrollments (id) on delete cascade,
  lesson_id uuid not null references public.course_lessons (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  completed_at timestamptz,
  quiz_score int check (quiz_score between 0 and 100),
  quiz_attempts int not null default 0,
  primary key (enrollment_id, lesson_id)
);
create index course_progress_client_idx on public.course_progress (client_id);

-- Kaufanfragen und Zahlungen verknüpfen (Freischaltung erfolgt nach Zahlungseingang)
alter table public.coaching_payments add column course_id uuid references public.courses (id) on delete set null;
create index coaching_payments_course_idx on public.coaching_payments (course_id) where course_id is not null;
-- Bibliotheksfreigaben, die aus einer Kurseinschreibung entstehen (werden bei Ende/Löschen mit entfernt)
alter table public.library_item_targets add column course_enrollment_id uuid references public.course_enrollments (id) on delete cascade;

-- ---------------------------------------------------------------------
-- Konsistenz
-- ---------------------------------------------------------------------
create or replace function private.course_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.workout_program_id is not null and not exists (
      select 1 from public.workout_programs p where p.id = new.workout_program_id and p.organization_id = new.organization_id
        and p.client_id is null and p.archived_at is null) then
    raise exception 'program_mismatch' using errcode = '23514';
  end if;
  if new.status = 'published' then
    if new.workout_program_id is not null and not exists (
        select 1 from public.workout_program_versions v where v.program_id = new.workout_program_id and v.status <> 'draft') then
      raise exception 'program_unpublished' using errcode = '22023';
    end if;
    if not exists (select 1 from public.course_lessons l where l.course_id = new.id) then
      raise exception 'course_empty' using errcode = '22023';
    end if;
    if tg_op = 'INSERT' or old.status <> 'published' then new.published_at := now(); end if;
  end if;
  if tg_op = 'INSERT' and coalesce(auth.role(), '') = 'authenticated' then new.created_by := auth.uid(); end if;
  return new;
end $$;
create trigger courses_guard before insert or update on public.courses for each row execute function private.course_guard();

create or replace function private.course_child_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.courses where id = new.course_id) is distinct from new.organization_id then
    raise exception 'course_org_mismatch' using errcode = '23514';
  end if;
  if tg_table_name = 'course_lessons' then
    if (select course_id from public.course_modules where id = new.module_id) is distinct from new.course_id then
      raise exception 'module_mismatch' using errcode = '23514';
    end if;
    if new.prerequisite_lesson_id is not null and (select course_id from public.course_lessons where id = new.prerequisite_lesson_id) is distinct from new.course_id then
      raise exception 'prerequisite_mismatch' using errcode = '23514';
    end if;
    if new.library_item_id is not null and not exists (
        select 1 from public.library_items i where i.id = new.library_item_id and i.organization_id = new.organization_id and i.kind in ('file', 'video', 'link')) then
      raise exception 'library_mismatch' using errcode = '23514';
    end if;
    if new.quiz is not null and exists (
        select 1 from jsonb_array_elements(new.quiz) q
        where jsonb_typeof(q->'question') <> 'string' or char_length(q->>'question') not between 1 and 500
           or jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') not between 2 and 8) then
      raise exception 'quiz_invalid' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
create trigger course_modules_guard before insert or update on public.course_modules for each row execute function private.course_child_guard();
create trigger course_lessons_guard before insert or update on public.course_lessons for each row execute function private.course_child_guard();

create or replace function private.course_key_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_quiz jsonb;
begin
  select l.quiz into v_quiz from public.course_lessons l where l.id = new.lesson_id and l.organization_id = new.organization_id;
  if v_quiz is null or jsonb_array_length(new.answers) <> jsonb_array_length(v_quiz) then
    raise exception 'quiz_invalid' using errcode = '22023';
  end if;
  -- Je Frage: nichtleeres Array gültiger Antwortindizes
  if exists (
      select 1 from jsonb_array_elements(new.answers) with ordinality a(v, i)
      where jsonb_typeof(a.v) <> 'array' or jsonb_array_length(a.v) = 0
         or exists (select 1 from jsonb_array_elements(a.v) x
                    where jsonb_typeof(x) <> 'number' or (x)::int < 0 or (x)::int >= jsonb_array_length(v_quiz->(a.i::int - 1)->'options'))) then
    raise exception 'quiz_invalid' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger course_quiz_keys_guard before insert or update on public.course_quiz_keys for each row execute function private.course_key_guard();

create or replace function private.course_enrollment_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.courses where id = new.course_id) is distinct from new.organization_id
     or (select organization_id from public.clients where id = new.client_id) is distinct from new.organization_id then
    raise exception 'course_org_mismatch' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (new.course_id <> old.course_id or new.client_id <> old.client_id or new.organization_id <> old.organization_id) then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger course_enrollments_guard before insert or update on public.course_enrollments for each row execute function private.course_enrollment_guard();

-- ---------------------------------------------------------------------
-- Zugriff
-- ---------------------------------------------------------------------
-- Aktive Einschreibung des angemeldeten Kunden für einen Kurs
create or replace function private.my_enrollment(p_course uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.course_enrollments e
  join public.clients c on c.id = e.client_id and c.user_id = (select auth.uid()) and c.status not in ('archived', 'cancelled', 'prospect')
  join public.courses k on k.id = e.course_id and k.status <> 'draft'
  join public.organizations o on o.id = e.organization_id and o.status = 'active'
  where e.course_id = p_course and e.status = 'active' and (e.access_until is null or e.access_until > now())
  limit 1;
$$;

-- Lektion für den angemeldeten Kunden freigeschaltet? (Einschreibung, Wartezeit des Kapitels, Voraussetzung erfüllt)
create or replace function private.lesson_unlocked(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
    join public.course_enrollments e on e.id = private.my_enrollment(l.course_id)
    where l.id = p_lesson
      and e.started_at + make_interval(days => m.unlock_after_days) <= now()
      and (l.prerequisite_lesson_id is null or exists (
        select 1 from public.course_progress p where p.enrollment_id = e.id and p.lesson_id = l.prerequisite_lesson_id and p.completed_at is not null))
  );
$$;

-- Kunde sieht veröffentlichte Kurse seiner Organisation (Kursbibliothek mit Vorschau)
create or replace function private.can_browse_course(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.courses k
    join public.clients c on c.organization_id = k.organization_id and c.user_id = (select auth.uid()) and c.status not in ('archived', 'cancelled', 'prospect')
    join public.organizations o on o.id = k.organization_id and o.status = 'active'
    where k.id = p_course and k.status = 'published' and (k.access <> 'invite' or private.my_enrollment(k.id) is not null)
  ) or private.my_enrollment(p_course) is not null;
$$;

alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_quiz_keys enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_progress enable row level security;

create policy courses_select on public.courses for select to authenticated using (private.is_org_staff(organization_id) or private.can_browse_course(id));
create policy courses_insert on public.courses for insert to authenticated with check (private.has_permission(organization_id, 'library.manage'));
create policy courses_update on public.courses for update to authenticated
  using (private.has_permission(organization_id, 'library.manage')) with check (private.has_permission(organization_id, 'library.manage'));
create policy courses_delete on public.courses for delete to authenticated using (private.has_permission(organization_id, 'library.manage'));

create policy course_modules_select on public.course_modules for select to authenticated using (private.is_org_staff(organization_id) or private.can_browse_course(course_id));
create policy course_modules_write on public.course_modules for all to authenticated
  using (private.has_permission(organization_id, 'library.manage')) with check (private.has_permission(organization_id, 'library.manage'));

-- Lektionsinhalte nur für das Team oder bei freigeschalteter Lektion; die Gliederung liefert course_outline()
create policy course_lessons_select on public.course_lessons for select to authenticated using (private.is_org_staff(organization_id) or private.lesson_unlocked(id));
create policy course_lessons_write on public.course_lessons for all to authenticated
  using (private.has_permission(organization_id, 'library.manage')) with check (private.has_permission(organization_id, 'library.manage'));

create policy course_quiz_keys_staff on public.course_quiz_keys for all to authenticated
  using (private.has_permission(organization_id, 'library.manage')) with check (private.has_permission(organization_id, 'library.manage'));

create policy course_enrollments_select on public.course_enrollments for select to authenticated
  using (private.is_org_staff(organization_id) or private.is_own_client(client_id));
create policy course_enrollments_insert on public.course_enrollments for insert to authenticated
  with check (private.has_permission(organization_id, 'library.manage') and source = 'manual' and granted_by = (select auth.uid()));
create policy course_enrollments_update on public.course_enrollments for update to authenticated
  using (private.has_permission(organization_id, 'library.manage')) with check (private.has_permission(organization_id, 'library.manage'));
create policy course_enrollments_delete on public.course_enrollments for delete to authenticated using (private.has_permission(organization_id, 'library.manage'));

-- Fortschritt schreibt nur das System (RPCs); lesen dürfen Team und der Kunde selbst
create policy course_progress_select on public.course_progress for select to authenticated
  using (private.is_org_staff(organization_id) or private.is_own_client(client_id));

-- ---------------------------------------------------------------------
-- Einschreibung: Bibliotheksfreigaben und Trainingsprogramm
-- ---------------------------------------------------------------------
-- Medien der Lektionen gezielt für eingeschriebene Kunden freigeben, zeitversetzt wie die Kapitel
create or replace function private.sync_course_targets(p_course uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.library_item_targets t using public.course_enrollments e
  where t.course_enrollment_id = e.id and e.course_id = p_course;
  insert into public.library_item_targets (item_id, organization_id, client_id, available_from, course_enrollment_id)
  select distinct on (l.library_item_id, e.client_id) l.library_item_id, e.organization_id, e.client_id,
         e.started_at + make_interval(days => m.unlock_after_days), e.id
  from public.course_enrollments e
  join public.course_lessons l on l.course_id = e.course_id and l.library_item_id is not null
  join public.course_modules m on m.id = l.module_id
  where e.course_id = p_course and e.status = 'active' and (e.access_until is null or e.access_until > now())
  order by l.library_item_id, e.client_id, m.unlock_after_days
  on conflict (item_id, client_id) where client_id is not null do nothing;
end $$;

create or replace function private.course_targets_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_course_targets(coalesce(new.course_id, old.course_id));
  return null;
end $$;
create trigger course_lessons_targets after insert or delete or update of library_item_id, module_id on public.course_lessons
  for each row execute function private.course_targets_trigger();
create trigger course_modules_targets after update of unlock_after_days on public.course_modules
  for each row execute function private.course_targets_trigger();
create trigger course_enrollments_targets after insert or update of status, access_until, started_at on public.course_enrollments
  for each row execute function private.course_targets_trigger();

-- Programm des Kurses beim Start zuweisen (einmalig, ab heute)
create or replace function private.course_enrollment_program()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_program uuid;
begin
  select k.workout_program_id into v_program from public.courses k where k.id = new.course_id;
  if new.status = 'active' and v_program is not null and not exists (
      select 1 from public.program_assignments a where a.client_id = new.client_id and a.program_id = v_program and a.status in ('scheduled', 'active', 'paused')) then
    insert into public.program_assignments (organization_id, program_id, client_id, start_date, status, assigned_by)
    values (new.organization_id, v_program, new.client_id, private.org_today(new.organization_id), 'active', new.granted_by);
  end if;
  return null;
end $$;
create trigger course_enrollments_program after insert on public.course_enrollments
  for each row execute function private.course_enrollment_program();

-- Freischaltung nach Zahlungseingang (manuell verbucht oder über den Connect-Webhook)
create or replace function private.course_payment_paid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_course public.courses;
begin
  if new.course_id is null or new.status <> 'paid' or old.status = 'paid' then return null; end if;
  select * into v_course from public.courses where id = new.course_id;
  if v_course.id is null then return null; end if;
  insert into public.course_enrollments (course_id, organization_id, client_id, source, status, started_at, access_until)
  values (v_course.id, new.organization_id, new.client_id, 'purchase', 'active', now(),
          case when v_course.billing = 'monthly' then now() + interval '1 month'
               when v_course.duration_days is not null then now() + make_interval(days => v_course.duration_days) end)
  on conflict (course_id, client_id) do update set
    status = 'active', source = 'purchase',
    access_until = case
      when v_course.billing = 'monthly' then greatest(coalesce(public.course_enrollments.access_until, now()), now()) + interval '1 month'
      when v_course.duration_days is not null then greatest(coalesce(public.course_enrollments.access_until, now()), now()) + make_interval(days => v_course.duration_days)
      else null end;
  return null;
end $$;
create trigger coaching_payments_course after update of status on public.coaching_payments
  for each row execute function private.course_payment_paid();

-- Abschluss: alle Lektionen erledigt
create or replace function private.course_check_completion(p_enrollment uuid)
returns void language sql security definer set search_path = '' as $$
  update public.course_enrollments e set completed_at = now()
  where e.id = p_enrollment and e.completed_at is null
    and not exists (
      select 1 from public.course_lessons l where l.course_id = e.course_id
        and not exists (select 1 from public.course_progress p where p.enrollment_id = e.id and p.lesson_id = l.id and p.completed_at is not null));
$$;

-- ---------------------------------------------------------------------
-- RPCs für Kunden
-- ---------------------------------------------------------------------
create or replace function public.enroll_free_course(p_course uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_course public.courses; v_client uuid; v_id uuid := gen_random_uuid();
begin
  select * into v_course from public.courses where id = p_course and status = 'published' and access = 'free';
  if v_course.id is null or not private.can_browse_course(p_course) then raise exception 'not_found' using errcode = 'P0002'; end if;
  select c.id into v_client from public.clients c where c.organization_id = v_course.organization_id and c.user_id = auth.uid()
    and c.status not in ('archived', 'cancelled', 'prospect');
  insert into public.course_enrollments (id, course_id, organization_id, client_id, source, access_until)
  values (v_id, p_course, v_course.organization_id, v_client, 'free', case when v_course.duration_days is not null then now() + make_interval(days => v_course.duration_days) end)
  on conflict (course_id, client_id) do update set status = 'active',
    access_until = case when v_course.duration_days is not null then now() + make_interval(days => v_course.duration_days) end
    where public.course_enrollments.status = 'ended' or public.course_enrollments.access_until <= now()
  returning id into v_id;
  return coalesce(v_id, (select id from public.course_enrollments where course_id = p_course and client_id = v_client));
end $$;

-- Kaufanfrage: offene Forderung über die bestehende Zahlungsverwaltung (keine Kursinhalte an Stripe)
create or replace function public.request_course_purchase(p_course uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_course public.courses; v_client uuid; v_id uuid; v_coach uuid;
begin
  select * into v_course from public.courses where id = p_course and status = 'published' and access = 'paid';
  if v_course.id is null or not private.can_browse_course(p_course) then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.org_has_feature(v_course.organization_id, 'payments') then raise exception 'plan_feature_payments' using errcode = '54000'; end if;
  select c.id into v_client from public.clients c where c.organization_id = v_course.organization_id and c.user_id = auth.uid()
    and c.status not in ('archived', 'cancelled', 'prospect');
  -- Bereits offene Forderung wiederverwenden
  select p.id into v_id from public.coaching_payments p where p.course_id = p_course and p.client_id = v_client and p.status = 'open' limit 1;
  if v_id is not null then return v_id; end if;
  if v_course.billing = 'one_time' and private.my_enrollment(p_course) is not null then raise exception 'already_enrolled' using errcode = '23505'; end if;
  if (select count(*) from public.coaching_payments p where p.client_id = v_client and p.course_id is not null and p.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  v_id := gen_random_uuid();
  insert into public.coaching_payments (id, organization_id, client_id, description, amount_cents, currency, due_date, course_id)
  values (v_id, v_course.organization_id, v_client, left('Kurs: ' || v_course.title, 200), v_course.price_cents, v_course.currency, private.org_today(v_course.organization_id), p_course);
  -- Zuständige Coaches informieren
  for v_coach in
    select m.user_id from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id
    where a.client_id = v_client and a.is_primary
  loop
    perform private.notify(v_coach, v_course.organization_id, 'payment', 'coach.course_purchase', jsonb_build_object('course', v_course.title), '/app/zahlungen', 'course-purchase:' || v_id);
  end loop;
  return v_id;
end $$;

create or replace function public.complete_course_lesson(p_lesson uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_l public.course_lessons; v_e public.course_enrollments;
begin
  select * into v_l from public.course_lessons where id = p_lesson;
  if v_l.id is null or not private.lesson_unlocked(p_lesson) then raise exception 'locked' using errcode = '42501'; end if;
  if v_l.quiz is not null then raise exception 'quiz_required' using errcode = '22023'; end if;
  select * into v_e from public.course_enrollments where id = private.my_enrollment(v_l.course_id);
  insert into public.course_progress (enrollment_id, lesson_id, organization_id, client_id, completed_at)
  values (v_e.id, p_lesson, v_e.organization_id, v_e.client_id, now())
  on conflict (enrollment_id, lesson_id) do update set completed_at = coalesce(public.course_progress.completed_at, now());
  perform private.course_check_completion(v_e.id);
end $$;

-- Quiz serverseitig auswerten (Lösungen verlassen nie die Datenbank)
create or replace function public.submit_course_quiz(p_lesson uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_l public.course_lessons; v_e public.course_enrollments; v_key jsonb; v_total int; v_right int := 0; v_score int; v_passed boolean; v_results jsonb := '[]'::jsonb; i int;
  v_given jsonb; v_expected jsonb;
begin
  select * into v_l from public.course_lessons where id = p_lesson;
  if v_l.id is null or v_l.quiz is null or not private.lesson_unlocked(p_lesson) then raise exception 'locked' using errcode = '42501'; end if;
  select answers into v_key from public.course_quiz_keys where lesson_id = p_lesson;
  if v_key is null then raise exception 'quiz_invalid' using errcode = '22023'; end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> jsonb_array_length(v_key) then raise exception 'invalid_answers' using errcode = '22023'; end if;
  select * into v_e from public.course_enrollments where id = private.my_enrollment(v_l.course_id);
  if (select quiz_attempts from public.course_progress where enrollment_id = v_e.id and lesson_id = p_lesson) >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  v_total := jsonb_array_length(v_key);
  for i in 0 .. v_total - 1 loop
    v_given := (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from (select distinct (e)::int x from jsonb_array_elements(case when jsonb_typeof(p_answers->i) = 'array' then p_answers->i else '[]'::jsonb end) e where jsonb_typeof(e) = 'number') s);
    v_expected := (select jsonb_agg(x order by x) from (select distinct (e)::int x from jsonb_array_elements(v_key->i) e) s);
    if v_given = v_expected then v_right := v_right + 1; v_results := v_results || 'true'::jsonb; else v_results := v_results || 'false'::jsonb; end if;
  end loop;
  v_score := round(100.0 * v_right / v_total);
  v_passed := v_score >= v_l.pass_percent;
  insert into public.course_progress (enrollment_id, lesson_id, organization_id, client_id, completed_at, quiz_score, quiz_attempts)
  values (v_e.id, p_lesson, v_e.organization_id, v_e.client_id, case when v_passed then now() end, v_score, 1)
  on conflict (enrollment_id, lesson_id) do update set
    quiz_attempts = public.course_progress.quiz_attempts + 1,
    quiz_score = greatest(coalesce(public.course_progress.quiz_score, 0), v_score),
    completed_at = coalesce(public.course_progress.completed_at, case when v_passed then now() end);
  if v_passed then perform private.course_check_completion(v_e.id); end if;
  return jsonb_build_object('score', v_score, 'passed', v_passed, 'results', v_results);
end $$;

-- Gliederung mit Sperrstatus (Titel sind Vorschau; Inhalte nur über die RLS-geschützte Lektion)
create or replace function public.course_outline(p_course uuid)
returns table (module_id uuid, module_title text, module_position int, unlock_at timestamptz, lesson_id uuid, lesson_title text, lesson_position int,
               is_quiz boolean, unlocked boolean, completed boolean)
language sql stable security definer set search_path = '' as $$
  with e as (select * from public.course_enrollments where id = private.my_enrollment(p_course))
  select m.id, m.title, m.position, (select started_at from e) + make_interval(days => m.unlock_after_days),
         l.id, l.title, l.position, l.quiz is not null,
         private.lesson_unlocked(l.id),
         exists (select 1 from public.course_progress p where p.enrollment_id = (select id from e) and p.lesson_id = l.id and p.completed_at is not null)
  from public.course_modules m
  join public.course_lessons l on l.module_id = m.id
  where m.course_id = p_course and (private.can_browse_course(p_course) or private.is_org_staff(m.organization_id))
  order by m.position, m.created_at, l.position, l.created_at;
$$;

-- Ablauf von Zugängen (Abo nicht verlängert / Laufzeit vorbei) – vom Job aufgerufen
create or replace function public.expire_course_enrollments()
returns int language sql security definer set search_path = '' as $$
  with x as (
    update public.course_enrollments set status = 'ended'
    where status = 'active' and access_until is not null and access_until <= now()
    returning 1
  ) select count(*)::int from x;
$$;

revoke execute on function public.expire_course_enrollments() from public, anon, authenticated;
grant execute on function public.expire_course_enrollments() to service_role;
grant execute on function public.enroll_free_course(uuid) to authenticated;
grant execute on function public.request_course_purchase(uuid) to authenticated;
grant execute on function public.complete_course_lesson(uuid) to authenticated;
grant execute on function public.submit_course_quiz(uuid, jsonb) to authenticated;
grant execute on function public.course_outline(uuid) to authenticated;

grant select, insert, update, delete on public.courses, public.course_modules, public.course_lessons, public.course_quiz_keys, public.course_enrollments to authenticated;
grant select on public.course_progress to authenticated;
grant all on public.courses, public.course_modules, public.course_lessons, public.course_quiz_keys, public.course_enrollments, public.course_progress to service_role;
