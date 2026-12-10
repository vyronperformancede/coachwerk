-- Check-in-System: Vorlagen mit Fragen, Zeitpläne je Kunde, Check-ins mit Fragen-Snapshot,
-- Antworten, Anhänge, Coach-Feedback (Text/Audio/Video).
-- Keine automatischen Bewertungen oder Diagnosen – reine Dokumentation und Kommunikation.

create type public.checkin_question_kind as enum (
  'number', 'scale', 'short_text', 'long_text', 'yes_no', 'single_choice', 'multi_choice', 'photo', 'file'
);
create type public.checkin_status as enum ('open', 'submitted', 'reviewed', 'completed');

-- ---------------------------------------------------------------------
-- Vorlagen
-- ---------------------------------------------------------------------
create table public.checkin_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checkin_templates_org_idx on public.checkin_templates (organization_id, archived_at);
create trigger checkin_templates_touch before update on public.checkin_templates for each row execute function private.touch_updated_at();

create table public.checkin_questions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  template_id uuid not null references public.checkin_templates (id) on delete cascade,
  position smallint not null check (position between 0 and 99),
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  kind public.checkin_question_kind not null,
  label text not null check (char_length(label) between 1 and 200),
  help text check (char_length(help) <= 500),
  required boolean not null default false,
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  metric_key text check (metric_key ~ '^[a-z0-9_]{1,40}$'),
  unique (template_id, key),
  unique (template_id, position)
);

-- ---------------------------------------------------------------------
-- Zeitpläne (fester Starttag + Intervall in Tagen ⇒ feste Wochentage bei 7/14)
-- ---------------------------------------------------------------------
create table public.checkin_schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  template_id uuid not null references public.checkin_templates (id) on delete restrict,
  interval_days smallint not null check (interval_days between 1 and 120),
  start_date date not null,
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checkin_schedules_client_idx on public.checkin_schedules (client_id) where active;
create trigger checkin_schedules_touch before update on public.checkin_schedules for each row execute function private.touch_updated_at();
create trigger checkin_schedules_client_org before insert on public.checkin_schedules for each row execute function private.check_client_org();
create trigger checkin_schedules_protect before update on public.checkin_schedules for each row
  execute function private.protect_columns('organization_id', 'client_id', 'created_by', 'created_at');

-- ---------------------------------------------------------------------
-- Check-ins
-- ---------------------------------------------------------------------
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  template_id uuid references public.checkin_templates (id) on delete set null,
  schedule_id uuid references public.checkin_schedules (id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  -- Unveränderlicher Snapshot der Fragen zum Erstellzeitpunkt
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 60),
  due_date date not null,
  status public.checkin_status not null default 'open',
  client_note text check (char_length(client_note) <= 4000),
  call_requested boolean not null default false,
  needs_followup boolean not null default false,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  completed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (schedule_id, due_date)
);
create index checkins_client_due_idx on public.checkins (client_id, due_date desc);
create index checkins_org_status_idx on public.checkins (organization_id, status, due_date);
create trigger checkins_touch before update on public.checkins for each row execute function private.touch_updated_at();
create trigger checkins_client_org before insert on public.checkins for each row execute function private.check_client_org();
-- Direkte Updates (nur Team): Inhalte des Kunden und Bezugsdaten bleiben unverändert
create trigger checkins_protect before update on public.checkins for each row
  execute function private.protect_columns('organization_id', 'client_id', 'template_id', 'schedule_id', 'questions',
    'client_note', 'call_requested', 'submitted_at', 'created_by', 'created_at', 'reviewed_by', 'reviewed_at', 'completed_at');

-- Zeitstempel für Statuswechsel serverseitig setzen
create or replace function private.checkin_status_stamps()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'reviewed' then
      new.reviewed_at := coalesce(new.reviewed_at, now());
      new.reviewed_by := coalesce(new.reviewed_by, (select auth.uid()));
    elsif new.status = 'completed' then
      new.completed_at := now();
      new.reviewed_at := coalesce(new.reviewed_at, now());
      new.reviewed_by := coalesce(new.reviewed_by, (select auth.uid()));
    elsif new.status = 'open' then
      new.reviewed_at := null; new.reviewed_by := null; new.completed_at := null;
    end if;
  end if;
  return new;
end $$;
-- läuft nach checkins_protect (alphabetisch: "checkins_protect" < "checkins_stamps")
create trigger checkins_stamps before update on public.checkins for each row execute function private.checkin_status_stamps();

create table public.checkin_answers (
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  question_key text not null,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  kind public.checkin_question_kind not null,
  metric_key text,
  value_number numeric(12, 3),
  value_text text check (char_length(value_text) <= 4000),
  value_bool boolean,
  value_choices text[],
  primary key (checkin_id, question_key)
);
create index checkin_answers_metric_idx on public.checkin_answers (client_id, metric_key) where metric_key is not null;

create table public.checkin_attachments (
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  file_id uuid not null references public.files (id) on delete cascade,
  question_key text not null,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  primary key (checkin_id, file_id)
);
create index checkin_attachments_file_idx on public.checkin_attachments (file_id);

create table public.checkin_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  checkin_id uuid not null references public.checkins (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  kind text not null default 'text' check (kind in ('text', 'audio', 'video')),
  body text check (char_length(body) <= 8000),
  file_id uuid references public.files (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'text' and body is not null and char_length(body) >= 1) or (kind <> 'text' and file_id is not null))
);
create index checkin_feedback_checkin_idx on public.checkin_feedback (checkin_id, created_at);
create trigger checkin_feedback_client_org before insert on public.checkin_feedback for each row execute function private.check_client_org();

create or replace function private.checkin_feedback_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.checkins c where c.id = new.checkin_id and c.client_id = new.client_id) then
    raise exception 'checkin_client_mismatch' using errcode = '23514';
  end if;
  if new.file_id is not null and not exists (
    select 1 from public.files f where f.id = new.file_id and f.client_id = new.client_id
      and f.purpose = 'checkin_feedback' and f.uploaded_by = (select auth.uid()) and f.status = 'ready'
  ) then
    raise exception 'file_not_allowed' using errcode = '42501';
  end if;
  -- Feedback zu einem eingereichten Check-in markiert ihn als bearbeitet
  update public.checkins set status = 'reviewed' where id = new.checkin_id and status = 'submitted';
  return new;
end $$;
create trigger checkin_feedback_consistency before insert on public.checkin_feedback for each row execute function private.checkin_feedback_consistency();

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
create or replace function private.org_today(p_org uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select timezone from public.organizations where id = p_org), 'Europe/Berlin'))::date;
$$;

create or replace function private.template_snapshot(p_template uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', q.key, 'kind', q.kind, 'label', q.label, 'help', q.help, 'required', q.required,
    'config', q.config, 'metric_key', q.metric_key) order by q.position), '[]'::jsonb)
  from public.checkin_questions q where q.template_id = p_template;
$$;

-- Fälligen Check-in je aktivem Zeitplan anlegen (nur jeweils der aktuellste Termin, idempotent)
create or replace function private.generate_checkins_for(p_client uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare s record; v_today date; v_due date; v_snapshot jsonb; v_count int := 0; v_title text;
begin
  for s in
    select sc.*, t.name as template_name from public.checkin_schedules sc
    join public.checkin_templates t on t.id = sc.template_id
    join public.clients c on c.id = sc.client_id
    where sc.active and (p_client is null or sc.client_id = p_client)
      and c.status in ('onboarding', 'active') and c.archived_at is null
  loop
    v_today := private.org_today(s.organization_id);
    continue when v_today < s.start_date;
    v_due := s.start_date + ((v_today - s.start_date) / s.interval_days) * s.interval_days;
    v_snapshot := private.template_snapshot(s.template_id);
    continue when jsonb_array_length(v_snapshot) = 0;
    insert into public.checkins (organization_id, client_id, template_id, schedule_id, title, questions, due_date, created_by)
    values (s.organization_id, s.client_id, s.template_id, s.id, s.template_name, v_snapshot, v_due, s.created_by)
    on conflict (schedule_id, due_date) do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Vorlage samt Fragen speichern (ersetzt die Fragenliste vollständig)
create or replace function public.save_checkin_template(p_org uuid, p_template uuid, p_name text, p_description text, p_questions jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_template; q jsonb; i int := 0;
begin
  if not private.has_permission(p_org, 'checkins.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 60 then
    raise exception 'questions_invalid' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.checkin_templates (organization_id, name, description, created_by)
    values (p_org, p_name, nullif(p_description, ''), (select auth.uid())) returning id into v_id;
  else
    update public.checkin_templates set name = p_name, description = nullif(p_description, '')
    where id = v_id and organization_id = p_org;
    if not found then raise exception 'forbidden' using errcode = '42501'; end if;
    delete from public.checkin_questions where template_id = v_id;
  end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    insert into public.checkin_questions (organization_id, template_id, position, key, kind, label, help, required, config, metric_key)
    values (p_org, v_id, i, q->>'key', (q->>'kind')::public.checkin_question_kind, q->>'label', nullif(q->>'help', ''),
            coalesce((q->>'required')::boolean, false), coalesce(q->'config', '{}'::jsonb), nullif(q->>'metric_key', ''));
    i := i + 1;
  end loop;
  return v_id;
end $$;

-- Einzelnen Check-in sofort anfordern (außerhalb des Zeitplans)
create or replace function public.request_checkin(p_client uuid, p_template uuid, p_due date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid(); v_snapshot jsonb; v_name text;
begin
  select organization_id into v_org from public.clients where id = p_client;
  if v_org is null or not private.can_staff_client_perm(p_client, 'checkins.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select name into v_name from public.checkin_templates where id = p_template and organization_id = v_org and archived_at is null;
  if v_name is null then raise exception 'template_not_found' using errcode = '42501'; end if;
  v_snapshot := private.template_snapshot(p_template);
  insert into public.checkins (id, organization_id, client_id, template_id, title, questions, due_date, created_by)
  values (v_id, v_org, p_client, p_template, v_name, v_snapshot, p_due, (select auth.uid()));
  return v_id;
end $$;

-- Fällige Check-ins für einen Kunden erzeugen (vom Kunden oder Team beim Öffnen aufgerufen)
create or replace function public.sync_due_checkins(p_client uuid)
returns int language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.generate_checkins_for(p_client);
end $$;

-- Systemjob (Cron): alle Organisationen – nur service_role
create or replace function public.generate_due_checkins()
returns int language sql security definer set search_path = '' as $$
  select private.generate_checkins_for(null);
$$;
revoke execute on function public.generate_due_checkins() from public, anon, authenticated;
grant execute on function public.generate_due_checkins() to service_role;

-- Antworten speichern (Entwurf) oder einreichen. Validiert gegen den Fragen-Snapshot.
create or replace function public.submit_checkin(p_checkin uuid, p_answers jsonb, p_note text, p_call_requested boolean, p_final boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.checkins; q jsonb; a jsonb; v_kind text; v_key text; v_num numeric; v_cfg jsonb;
        v_choices text[]; v_allowed text[]; v_files uuid[]; v_has boolean; v_text text;
begin
  select * into c from public.checkins where id = p_checkin for update;
  if c.id is null or not private.is_own_client(c.client_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if c.status not in ('open', 'submitted') then
    raise exception 'checkin_locked' using errcode = '42501';
  end if;
  if p_final is not true and c.status = 'submitted' then
    raise exception 'checkin_locked' using errcode = '42501';
  end if;
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'answers_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 4000 then raise exception 'answers_invalid' using errcode = '22023'; end if;

  delete from public.checkin_answers where checkin_id = c.id;
  delete from public.checkin_attachments where checkin_id = c.id;

  for q in select * from jsonb_array_elements(c.questions) loop
    v_key := q->>'key'; v_kind := q->>'kind'; v_cfg := coalesce(q->'config', '{}'::jsonb);
    a := p_answers -> v_key;
    v_has := a is not null and a <> 'null'::jsonb;

    if v_kind in ('number', 'scale') then
      if v_has then
        if jsonb_typeof(a) <> 'number' then raise exception 'answer_invalid:%', v_key using errcode = '22023'; end if;
        v_num := (a #>> '{}')::numeric;
        if (v_cfg ? 'min' and v_num < (v_cfg->>'min')::numeric) or (v_cfg ? 'max' and v_num > (v_cfg->>'max')::numeric) then
          raise exception 'answer_range:%', v_key using errcode = '22023';
        end if;
        insert into public.checkin_answers (checkin_id, question_key, organization_id, client_id, kind, metric_key, value_number)
        values (c.id, v_key, c.organization_id, c.client_id, v_kind::public.checkin_question_kind, q->>'metric_key', v_num);
      end if;
    elsif v_kind in ('short_text', 'long_text') then
      v_text := case when v_has and jsonb_typeof(a) = 'string' then btrim(a #>> '{}') end;
      if v_has and jsonb_typeof(a) <> 'string' then raise exception 'answer_invalid:%', v_key using errcode = '22023'; end if;
      v_has := coalesce(v_text, '') <> '';
      if v_has then
        if (v_kind = 'short_text' and char_length(v_text) > 300) or char_length(v_text) > 4000 then
          raise exception 'answer_invalid:%', v_key using errcode = '22023';
        end if;
        insert into public.checkin_answers (checkin_id, question_key, organization_id, client_id, kind, metric_key, value_text)
        values (c.id, v_key, c.organization_id, c.client_id, v_kind::public.checkin_question_kind, q->>'metric_key', v_text);
      end if;
    elsif v_kind = 'yes_no' then
      if v_has then
        if jsonb_typeof(a) <> 'boolean' then raise exception 'answer_invalid:%', v_key using errcode = '22023'; end if;
        insert into public.checkin_answers (checkin_id, question_key, organization_id, client_id, kind, metric_key, value_bool)
        values (c.id, v_key, c.organization_id, c.client_id, 'yes_no', q->>'metric_key', (a #>> '{}')::boolean);
      end if;
    elsif v_kind in ('single_choice', 'multi_choice') then
      if v_has then
        if jsonb_typeof(a) <> 'array' then raise exception 'answer_invalid:%', v_key using errcode = '22023'; end if;
        select array_agg(x) into v_choices from jsonb_array_elements_text(a) x;
        select array_agg(x) into v_allowed from jsonb_array_elements_text(coalesce(v_cfg->'choices', '[]'::jsonb)) x;
        v_has := coalesce(array_length(v_choices, 1), 0) > 0;
        if v_has and (not (v_choices <@ coalesce(v_allowed, '{}')) or (v_kind = 'single_choice' and array_length(v_choices, 1) > 1)) then
          raise exception 'answer_invalid:%', v_key using errcode = '22023';
        end if;
        if v_has then
          insert into public.checkin_answers (checkin_id, question_key, organization_id, client_id, kind, metric_key, value_choices)
          values (c.id, v_key, c.organization_id, c.client_id, v_kind::public.checkin_question_kind, q->>'metric_key', v_choices);
        end if;
      end if;
    elsif v_kind in ('photo', 'file') then
      if v_has then
        if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 6 then raise exception 'answer_invalid:%', v_key using errcode = '22023'; end if;
        select array_agg(x::uuid) into v_files from jsonb_array_elements_text(a) x;
        v_has := coalesce(array_length(v_files, 1), 0) > 0;
        if v_has then
          if (select count(*) from public.files f where f.id = any (v_files) and f.client_id = c.client_id
                and f.purpose = 'checkin' and f.status = 'ready' and f.uploaded_by = (select auth.uid())
                and (v_kind = 'file' or f.mime_type like 'image/%')) <> array_length(v_files, 1) then
            raise exception 'file_not_allowed' using errcode = '42501';
          end if;
          insert into public.checkin_attachments (checkin_id, file_id, question_key, organization_id, client_id)
          select c.id, x, v_key, c.organization_id, c.client_id from unnest(v_files) x on conflict do nothing;
        end if;
      end if;
    end if;

    if p_final and coalesce((q->>'required')::boolean, false) and not v_has then
      raise exception 'answer_required:%', v_key using errcode = '22023';
    end if;
  end loop;

  update public.checkins set
    client_note = nullif(btrim(coalesce(p_note, '')), ''),
    call_requested = coalesce(p_call_requested, false),
    status = case when p_final then 'submitted'::public.checkin_status else status end,
    submitted_at = case when p_final then now() else submitted_at end
  where id = c.id;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.checkin_templates enable row level security;
alter table public.checkin_questions enable row level security;
alter table public.checkin_schedules enable row level security;
alter table public.checkins enable row level security;
alter table public.checkin_answers enable row level security;
alter table public.checkin_attachments enable row level security;
alter table public.checkin_feedback enable row level security;

create policy checkin_templates_select on public.checkin_templates for select to authenticated using (private.is_org_staff(organization_id));
create policy checkin_templates_update on public.checkin_templates for update to authenticated
  using (private.has_permission(organization_id, 'checkins.manage'))
  with check (private.has_permission(organization_id, 'checkins.manage'));
create policy checkin_questions_select on public.checkin_questions for select to authenticated using (private.is_org_staff(organization_id));

create policy checkin_schedules_select on public.checkin_schedules for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage')
);
create policy checkin_schedules_write on public.checkin_schedules for all to authenticated
  using (private.can_staff_client_perm(client_id, 'checkins.manage'))
  with check (private.can_staff_client_perm(client_id, 'checkins.manage')
    and exists (select 1 from public.checkin_templates t where t.id = template_id and t.organization_id = checkin_schedules.organization_id));

create policy checkins_select on public.checkins for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage')
);
create policy checkins_update on public.checkins for update to authenticated
  using (private.can_staff_client_perm(client_id, 'checkins.manage'))
  with check (private.can_staff_client_perm(client_id, 'checkins.manage'));
create policy checkins_delete on public.checkins for delete to authenticated using (
  status = 'open' and private.can_staff_client_perm(client_id, 'checkins.manage')
);

create policy checkin_answers_select on public.checkin_answers for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage')
);
create policy checkin_attachments_select on public.checkin_attachments for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage')
);

create policy checkin_feedback_select on public.checkin_feedback for select to authenticated using (
  private.is_own_client(client_id) or private.can_staff_client_perm(client_id, 'checkins.manage')
);
create policy checkin_feedback_insert on public.checkin_feedback for insert to authenticated with check (
  author_id = (select auth.uid()) and private.can_staff_client_perm(client_id, 'checkins.manage')
);
create policy checkin_feedback_delete on public.checkin_feedback for delete to authenticated using (author_id = (select auth.uid()));

grant execute on all functions in schema private to authenticated;
