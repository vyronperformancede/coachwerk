-- Erweiterung Paket 2: Coaching-Roadmap (§6), Wochenberichte (§18), Kundenbindung/Befragungen (§19),
-- Assessments (§16). Alle Tabellen mandantenbezogen, RLS über private.*-Hilfsfunktionen.

-- ---------------------------------------------------------------------
-- Zeitgesteuerte Freischaltung je Empfänger (Bibliothek): Ziel-Eintrag mit eigenem Freigabezeitpunkt
-- ---------------------------------------------------------------------
alter table public.library_item_targets add column available_from timestamptz;

create or replace function private.client_library_access(p_item uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
  from public.library_items i
  join public.clients c on c.organization_id = i.organization_id and c.user_id = (select auth.uid())
    and c.status not in ('archived', 'cancelled', 'prospect')
  join public.organizations o on o.id = i.organization_id and o.status = 'active'
  where i.id = p_item and i.status = 'published'
    and (i.available_from is null or i.available_from <= now())
    and (
      i.audience = 'all_clients'
      or (i.audience = 'selected' and exists (
        select 1 from public.library_item_targets t
        where t.item_id = i.id and (t.available_from is null or t.available_from <= now()) and (
          t.client_id = c.id
          or exists (select 1 from public.client_group_members gm where gm.group_id = t.group_id and gm.client_id = c.id)
        )
      ))
    )
  limit 1;
$$;

-- ---------------------------------------------------------------------
-- §6 Coaching-Roadmap
-- ---------------------------------------------------------------------
create table public.roadmap_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind text not null check (kind in ('phase', 'milestone', 'goal', 'training_block', 'nutrition_phase', 'checkin', 'appointment', 'task', 'content')),
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 2000),
  start_date date not null,
  end_date date,
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  visible_to_client boolean not null default true,
  library_item_id uuid references public.library_items (id) on delete set null,
  program_id uuid references public.workout_programs (id) on delete set null,
  nutrition_plan_id uuid references public.nutrition_plans (id) on delete set null,
  completed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (kind <> 'content' or library_item_id is not null)
);
create index roadmap_items_client_idx on public.roadmap_items (client_id, start_date);
create trigger roadmap_items_touch before update on public.roadmap_items for each row execute function private.touch_updated_at();
create trigger roadmap_items_client_org before insert on public.roadmap_items for each row execute function private.check_client_org();
create trigger roadmap_items_protect before update on public.roadmap_items for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_by', 'created_at');

create or replace function private.roadmap_links_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.library_item_id is not null and not exists (select 1 from public.library_items x where x.id = new.library_item_id and x.organization_id = new.organization_id))
    or (new.program_id is not null and not exists (select 1 from public.workout_programs x where x.id = new.program_id and x.organization_id = new.organization_id))
    or (new.nutrition_plan_id is not null and not exists (select 1 from public.nutrition_plans x where x.id = new.nutrition_plan_id and x.organization_id = new.organization_id)) then
    raise exception 'link_org_mismatch' using errcode = '42501';
  end if;
  new.completed_at := case when new.status = 'done' then coalesce(new.completed_at, now()) else null end;
  return new;
end $$;
create trigger roadmap_items_links before insert or update on public.roadmap_items for each row execute function private.roadmap_links_org();

create table public.roadmap_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  -- [{kind, title, description, offset_days, duration_days}]
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger roadmap_templates_touch before update on public.roadmap_templates for each row execute function private.touch_updated_at();
create trigger roadmap_templates_protect before update on public.roadmap_templates for each row
  execute function private.protect_columns('organization_id', 'created_by', 'created_at');

alter table public.roadmap_items enable row level security;
alter table public.roadmap_templates enable row level security;

create policy roadmap_items_select on public.roadmap_items for select to authenticated using (
  (private.is_own_client(client_id) and visible_to_client) or private.can_coach_client(client_id) or private.can_staff_client_perm(client_id, 'progress.view')
);
create policy roadmap_items_write on public.roadmap_items for all to authenticated
  using (private.can_coach_client(client_id)) with check (private.can_coach_client(client_id));

create policy roadmap_templates_select on public.roadmap_templates for select to authenticated using (private.is_org_staff(organization_id));
create policy roadmap_templates_write on public.roadmap_templates for all to authenticated
  using (private.has_permission(organization_id, 'training.manage') or private.has_permission(organization_id, 'checkins.manage'))
  with check (private.has_permission(organization_id, 'training.manage') or private.has_permission(organization_id, 'checkins.manage'));

-- ---------------------------------------------------------------------
-- §18 Wochenberichte: Vorlagen und Berichte mit Freigabe
-- ---------------------------------------------------------------------
create table public.report_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  intro text check (char_length(intro) <= 2000),
  sections text[] not null default array['training', 'nutrition', 'checkins', 'activities', 'progress', 'tasks']
    check (sections <@ array['training', 'nutrition', 'checkins', 'activities', 'progress', 'tasks', 'habits']::text[] and cardinality(sections) >= 1),
  period_days smallint not null default 7 check (period_days in (7, 14, 28, 30)),
  auto_generate boolean not null default false,
  -- Wochentag der automatischen Entwurfserstellung (0 = Montag)
  weekday smallint not null default 0 check (weekday between 0 and 6),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger report_templates_touch before update on public.report_templates for each row execute function private.touch_updated_at();
create trigger report_templates_protect before update on public.report_templates for each row
  execute function private.protect_columns('organization_id', 'created_by', 'created_at');

create table public.client_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  template_id uuid references public.report_templates (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  intro text check (char_length(intro) <= 2000),
  sections text[] not null,
  period_from date not null,
  period_to date not null,
  -- Unveränderlicher Datenstand nach Freigabe (Kennzahlen aus dokumentierten Daten)
  data jsonb,
  data_generated_at timestamptz,
  coach_comment text check (char_length(coach_comment) <= 8000),
  status text not null default 'draft' check (status in ('draft', 'approved', 'sent')),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  read_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_to >= period_from),
  unique (client_id, template_id, period_from, period_to)
);
create index client_reports_client_idx on public.client_reports (client_id, period_to desc);
create index client_reports_org_status_idx on public.client_reports (organization_id, status);
create trigger client_reports_touch before update on public.client_reports for each row execute function private.touch_updated_at();
create trigger client_reports_client_org before insert on public.client_reports for each row execute function private.check_client_org();
create trigger client_reports_protect before update on public.client_reports for each row
  execute function private.protect_columns('organization_id', 'client_id', 'template_id', 'period_from', 'period_to', 'created_by', 'created_at');

-- Status-Regeln: Inhalt nur im Entwurf änderbar; Freigabe/Versand stempeln; Kunde setzt nur read_at
create or replace function private.client_report_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_own_client(old.client_id) and not private.can_coach_client(old.client_id) then
    if (to_jsonb(new) - 'read_at' - 'updated_at') is distinct from (to_jsonb(old) - 'read_at' - 'updated_at') or old.status <> 'sent' then
      raise exception 'client_read_only' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status <> 'draft' and (new.data is distinct from old.data or new.coach_comment is distinct from old.coach_comment
      or new.intro is distinct from old.intro or new.sections is distinct from old.sections or new.title is distinct from old.title) then
    raise exception 'report_locked' using errcode = 'P0001';
  end if;
  if new.status = 'approved' and old.status = 'draft' then
    if new.data is null then raise exception 'report_without_data' using errcode = 'P0001'; end if;
    new.approved_by := (select auth.uid()); new.approved_at := now();
  elsif new.status = 'sent' and old.status = 'approved' then
    new.sent_at := now();
    perform private.notify(c.user_id, c.organization_id, 'client', 'client.report_sent', '{}'::jsonb, '/kunde/berichte/' || new.id, 'report:' || new.id)
      from public.clients c where c.id = new.client_id and c.user_id is not null;
  elsif new.status = 'draft' and old.status = 'approved' then
    new.approved_by := null; new.approved_at := null;
  elsif new.status is distinct from old.status then
    raise exception 'invalid_status_change' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger client_reports_guard before update on public.client_reports for each row execute function private.client_report_guard();

alter table public.report_templates enable row level security;
alter table public.client_reports enable row level security;

create policy report_templates_select on public.report_templates for select to authenticated using (private.is_org_staff(organization_id));
create policy report_templates_write on public.report_templates for all to authenticated
  using (private.has_permission(organization_id, 'reports.view') and private.has_permission(organization_id, 'progress.view'))
  with check (private.has_permission(organization_id, 'reports.view') and private.has_permission(organization_id, 'progress.view'));

create policy client_reports_select on public.client_reports for select to authenticated using (
  (private.is_own_client(client_id) and status = 'sent') or private.can_staff_client_perm(client_id, 'progress.view')
);
create policy client_reports_insert on public.client_reports for insert to authenticated with check (
  status = 'draft' and private.can_staff_client_perm(client_id, 'progress.view') and private.can_coach_client(client_id)
);
create policy client_reports_update on public.client_reports for update to authenticated
  using ((private.is_own_client(client_id) and status = 'sent') or (private.can_staff_client_perm(client_id, 'progress.view') and private.can_coach_client(client_id)))
  with check ((private.is_own_client(client_id) and status = 'sent') or (private.can_staff_client_perm(client_id, 'progress.view') and private.can_coach_client(client_id)));
create policy client_reports_delete on public.client_reports for delete to authenticated using (
  status = 'draft' and private.can_coach_client(client_id)
);

-- Zeitgesteuerte Erstellung (Systemjob): Entwürfe ohne Daten für aktive Kunden; Coach wird benachrichtigt.
-- Die Kennzahlen werden beim Öffnen durch den Coach aus den dokumentierten Daten erzeugt und mit der Freigabe eingefroren.
create or replace function public.generate_report_drafts()
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int := 0; r record; v_today date; v_from date; v_id uuid;
begin
  for r in
    select t.*, c.id as client_id, c.first_name, c.last_name
    from public.report_templates t
    join public.organizations o on o.id = t.organization_id and o.status = 'active'
    join public.clients c on c.organization_id = t.organization_id and c.status = 'active'
    where t.auto_generate and t.archived_at is null
  loop
    v_today := (now() at time zone private.org_tz(r.organization_id))::date;
    if extract(isodow from v_today)::int - 1 <> r.weekday then continue; end if;
    v_from := v_today - r.period_days;
    insert into public.client_reports (organization_id, client_id, template_id, title, intro, sections, period_from, period_to)
    values (r.organization_id, r.client_id, r.id, left(r.name, 160), r.intro, r.sections, v_from, v_today - 1)
    on conflict (client_id, template_id, period_from, period_to) do nothing
    returning id into v_id;
    if v_id is not null then
      v_count := v_count + 1;
      perform private.notify(m.user_id, r.organization_id, 'client', 'coach.report_draft', jsonb_build_object('name', trim(r.first_name || ' ' || coalesce(r.last_name, ''))),
        '/app/berichte/' || v_id, 'report-draft:' || v_id)
      from public.coach_client_assignments a join public.organization_members m on m.id = a.member_id and m.status = 'active'
      where a.client_id = r.client_id;
    end if;
  end loop;
  return v_count;
end $$;
revoke all on function public.generate_report_drafts() from public, anon, authenticated;
grant execute on function public.generate_report_drafts() to service_role;

-- ---------------------------------------------------------------------
-- §19 Kundenbindung: freiwillige Befragungen, Feedback, Kündigungsgründe
-- ---------------------------------------------------------------------
create table public.surveys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null default 'satisfaction' check (kind in ('satisfaction', 'feedback', 'exit')),
  title text not null check (char_length(title) between 1 and 160),
  intro text check (char_length(intro) <= 2000),
  -- [{key, kind: rating|nps|text|choice, label, required, choices[]}]
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 30),
  status text not null default 'active' check (status in ('draft', 'active', 'closed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger surveys_touch before update on public.surveys for each row execute function private.touch_updated_at();
create trigger surveys_protect before update on public.surveys for each row execute function private.protect_columns('organization_id', 'created_by', 'created_at');

create table public.survey_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  survey_id uuid not null references public.surveys (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  -- Fragen-Snapshot zum Versandzeitpunkt
  questions jsonb not null,
  title text not null,
  intro text,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  declined_at timestamptz,
  answers jsonb check (answers is null or jsonb_typeof(answers) = 'object'),
  unique (survey_id, client_id, sent_at)
);
create index survey_requests_client_idx on public.survey_requests (client_id, sent_at desc);
create index survey_requests_survey_idx on public.survey_requests (survey_id);
create trigger survey_requests_client_org before insert on public.survey_requests for each row execute function private.check_client_org();

create or replace function private.survey_request_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.surveys;
begin
  if tg_op = 'INSERT' then
    select * into s from public.surveys where id = new.survey_id;
    if s.organization_id <> new.organization_id or s.status <> 'active' then raise exception 'survey_not_active' using errcode = 'P0001'; end if;
    new.questions := s.questions; new.title := s.title; new.intro := s.intro; new.sent_by := (select auth.uid());
    new.sent_at := now(); new.responded_at := null; new.declined_at := null; new.answers := null;
    perform private.notify(c.user_id, c.organization_id, 'client', 'client.survey_request', '{}'::jsonb, '/kunde/feedback/' || new.id, 'survey:' || new.id)
      from public.clients c where c.id = new.client_id and c.user_id is not null;
    return new;
  end if;
  -- Nur der Kunde antwortet oder lehnt ab, einmalig; sonst unveränderlich
  if not private.is_own_client(old.client_id) then raise exception 'client_only' using errcode = '42501'; end if;
  if old.responded_at is not null or old.declined_at is not null then raise exception 'already_answered' using errcode = 'P0001'; end if;
  if (to_jsonb(new) - 'answers' - 'responded_at' - 'declined_at') is distinct from (to_jsonb(old) - 'answers' - 'responded_at' - 'declined_at') then
    raise exception 'protected_columns' using errcode = '42501';
  end if;
  if new.declined_at is not null then
    new.declined_at := now(); new.answers := null; new.responded_at := null;
  else
    if new.answers is null then raise exception 'answers_required' using errcode = '22023'; end if;
    if pg_column_size(new.answers) > 20000 then raise exception 'answers_too_large' using errcode = '22023'; end if;
    new.responded_at := now();
  end if;
  return new;
end $$;
create trigger survey_requests_guard before insert or update on public.survey_requests for each row execute function private.survey_request_guard();

alter table public.surveys enable row level security;
alter table public.survey_requests enable row level security;

create policy surveys_select on public.surveys for select to authenticated using (private.is_org_staff(organization_id));
create policy surveys_write on public.surveys for all to authenticated
  using (private.has_permission(organization_id, 'clients.manage')) with check (private.has_permission(organization_id, 'clients.manage'));

create policy survey_requests_select on public.survey_requests for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_access_client(client_id)
);
create policy survey_requests_insert on public.survey_requests for insert to authenticated with check (
  private.has_permission(organization_id, 'clients.manage') and private.can_staff_access_client(client_id)
);
create policy survey_requests_update on public.survey_requests for update to authenticated
  using (private.is_own_client(client_id)) with check (private.is_own_client(client_id));
create policy survey_requests_delete on public.survey_requests for delete to authenticated using (
  responded_at is null and private.has_permission(organization_id, 'clients.manage') and private.can_staff_access_client(client_id)
);

-- ---------------------------------------------------------------------
-- §16 Assessment-Builder
-- ---------------------------------------------------------------------
create table public.assessment_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  -- [{key, label, category: strength|endurance|flexibility|mobility|coordination|custom, unit, higher_is_better, instructions}]
  tests jsonb not null check (jsonb_typeof(tests) = 'array' and jsonb_array_length(tests) between 1 and 40),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger assessment_templates_touch before update on public.assessment_templates for each row execute function private.touch_updated_at();
create trigger assessment_templates_protect before update on public.assessment_templates for each row
  execute function private.protect_columns('organization_id', 'created_by', 'created_at');

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  template_id uuid references public.assessment_templates (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  tests jsonb not null,
  performed_on date not null,
  coach_comment text check (char_length(coach_comment) <= 8000),
  visible_to_client boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assessments_client_idx on public.assessments (client_id, performed_on desc);
create trigger assessments_touch before update on public.assessments for each row execute function private.touch_updated_at();
create trigger assessments_client_org before insert on public.assessments for each row execute function private.check_client_org();
create trigger assessments_protect before update on public.assessments for each row
  execute function private.protect_columns('organization_id', 'client_id', 'template_id', 'tests', 'created_by', 'created_at');

create table public.assessment_results (
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  test_key text not null check (test_key ~ '^[a-z0-9_]{1,40}$'),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  value numeric(12, 3) check (value is null or (value > -1000000 and value < 1000000)),
  note text check (char_length(note) <= 1000),
  primary key (assessment_id, test_key)
);
create index assessment_results_client_idx on public.assessment_results (client_id, test_key);

create or replace function private.assessment_result_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select a.organization_id, a.client_id into new.organization_id, new.client_id from public.assessments a where a.id = new.assessment_id;
  if not exists (select 1 from public.assessments a, jsonb_array_elements(a.tests) t where a.id = new.assessment_id and t ->> 'key' = new.test_key) then
    raise exception 'unknown_test' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger assessment_results_consistency before insert or update on public.assessment_results for each row execute function private.assessment_result_consistency();

alter table public.assessment_templates enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_results enable row level security;

create policy assessment_templates_select on public.assessment_templates for select to authenticated using (private.is_org_staff(organization_id));
create policy assessment_templates_write on public.assessment_templates for all to authenticated
  using (private.has_permission(organization_id, 'training.manage')) with check (private.has_permission(organization_id, 'training.manage'));

create policy assessments_select on public.assessments for select to authenticated using (
  (private.is_own_client(client_id) and visible_to_client) or private.can_coach_client(client_id) or private.can_staff_client_perm(client_id, 'progress.view')
);
create policy assessments_write on public.assessments for all to authenticated
  using (private.can_staff_client_perm(client_id, 'training.manage')) with check (private.can_staff_client_perm(client_id, 'training.manage'));

create policy assessment_results_select on public.assessment_results for select to authenticated using (
  exists (select 1 from public.assessments a where a.id = assessment_id)
);
create policy assessment_results_write on public.assessment_results for all to authenticated
  using (private.can_staff_client_perm(client_id, 'training.manage')) with check (private.can_staff_client_perm(client_id, 'training.manage'));

grant execute on all functions in schema private to authenticated;
