-- Lead-Management: öffentliche Bewerbungsformulare, Pipeline, Aktivitäten, Empfehlungscodes,
-- E-Mail-Vorlagen (Versand über das eigene Mailprogramm), Erstgespräch-Buchung per Token, Umwandlung in Kunden.
-- Öffentliche Einreichung ausschließlich über SECURITY-DEFINER-RPCs (anon), keine direkten Tabellenrechte für anon.

create type public.lead_status as enum ('new', 'contacted', 'call_scheduled', 'offer_sent', 'won', 'rejected', 'waitlist');

create table public.lead_forms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  title text not null check (char_length(title) between 1 and 120),
  intro text check (char_length(intro) <= 4000),
  -- [{key, label, kind: short_text|long_text|number|yes_no|single_choice|multi_choice, required, options[]}]
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 30),
  success_text text check (char_length(success_text) <= 2000),
  waitlist_only boolean not null default false,
  booking_type_id uuid references public.appointment_types (id) on delete set null,
  booking_host_id uuid references auth.users (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, slug),
  check ((booking_type_id is null) = (booking_host_id is null))
);
create trigger lead_forms_touch before update on public.lead_forms for each row execute function private.touch_updated_at();
create trigger lead_forms_protect before update on public.lead_forms for each row execute function private.protect_columns('id', 'organization_id', 'created_at');

create table public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9-]{3,24}$'),
  label text check (char_length(label) <= 80),
  client_id uuid references public.clients (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, code)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  form_id uuid references public.lead_forms (id) on delete set null,
  status public.lead_status not null default 'new',
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  email extensions.citext check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 40),
  source text not null default 'manual' check (source ~ '^[a-z0-9_-]{1,40}$'),
  referral_code_id uuid references public.referral_codes (id) on delete set null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  privacy_consent_at timestamptz,
  assigned_user_id uuid references auth.users (id) on delete set null,
  follow_up_at date,
  package_id uuid,
  converted_client_id uuid references public.clients (id) on delete set null,
  status_changed_at timestamptz not null default now(),
  booking_token_hash text unique,
  booking_token_expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_org_status_idx on public.leads (organization_id, status, created_at desc);
create index leads_follow_up_idx on public.leads (organization_id, follow_up_at) where follow_up_at is not null;
create trigger leads_touch before update on public.leads for each row execute function private.touch_updated_at();
create trigger leads_protect before update on public.leads for each row
  execute function private.protect_columns('id', 'organization_id', 'form_id', 'answers', 'privacy_consent_at', 'created_at', 'created_by', 'booking_token_hash', 'booking_token_expires_at', 'converted_client_id');

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind text not null check (kind in ('note', 'status', 'email', 'call', 'meeting', 'system')),
  body text check (char_length(body) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, created_at desc);

create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  purpose text not null default 'lead' check (purpose in ('lead', 'client', 'general')),
  name text not null check (char_length(name) between 1 and 80),
  subject text not null check (char_length(subject) between 1 and 200),
  body text not null check (char_length(body) between 1 and 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger email_templates_touch before update on public.email_templates for each row execute function private.touch_updated_at();

-- Termine können einem Interessenten zugeordnet sein (Erstgespräch)
alter table public.appointments add column lead_id uuid references public.leads (id) on delete set null;
create index appointments_lead_idx on public.appointments (lead_id) where lead_id is not null;

-- Konsistenz und Statusprotokoll
create or replace function private.lead_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.form_id is not null and not exists (select 1 from public.lead_forms f where f.id = new.form_id and f.organization_id = new.organization_id) then
    raise exception 'form_org_mismatch' using errcode = '23514';
  end if;
  if new.referral_code_id is not null and not exists (select 1 from public.referral_codes r where r.id = new.referral_code_id and r.organization_id = new.organization_id) then
    raise exception 'referral_org_mismatch' using errcode = '23514';
  end if;
  if new.assigned_user_id is not null and not exists (select 1 from public.organization_members m where m.organization_id = new.organization_id
      and m.user_id = new.assigned_user_id and m.status = 'active' and m.role not in ('client', 'prospect')) then
    raise exception 'assignee_invalid' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and new.converted_client_id is not null and auth.role() in ('authenticated', 'anon') then
    raise exception 'converted_client_protected' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_changed_at := now();
    insert into public.lead_activities (organization_id, lead_id, kind, body, created_by)
    values (new.organization_id, new.id, 'status', old.status::text || ' → ' || new.status::text, auth.uid());
  end if;
  return new;
end $$;
create trigger leads_consistency before insert or update on public.leads for each row execute function private.lead_consistency();

create or replace function private.lead_child_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.leads l where l.id = new.lead_id and l.organization_id = new.organization_id) then
    raise exception 'lead_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger lead_activities_org before insert on public.lead_activities for each row execute function private.lead_child_org();

create or replace function private.referral_client_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null and not exists (select 1 from public.clients c where c.id = new.client_id and c.organization_id = new.organization_id) then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger referral_codes_org before insert or update on public.referral_codes for each row execute function private.referral_client_org();

-- Formular: Buchungstyp und Gastgeber müssen zur Organisation gehören
create or replace function private.lead_form_consistency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.booking_type_id is not null and not exists (select 1 from public.appointment_types t where t.id = new.booking_type_id and t.organization_id = new.organization_id) then
    raise exception 'type_org_mismatch' using errcode = '23514';
  end if;
  if new.booking_host_id is not null and not exists (select 1 from public.organization_members m where m.organization_id = new.organization_id
      and m.user_id = new.booking_host_id and m.status = 'active' and m.role not in ('client', 'prospect')) then
    raise exception 'host_invalid' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger lead_forms_consistency before insert or update on public.lead_forms for each row execute function private.lead_form_consistency();

-- Lead-bezogene Termine: Lead muss zur Organisation gehören
create or replace function private.appointment_lead_org()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.lead_id is not null and not exists (select 1 from public.leads l where l.id = new.lead_id and l.organization_id = new.organization_id) then
    raise exception 'lead_org_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger appointments_lead_org before insert or update on public.appointments for each row execute function private.appointment_lead_org();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.lead_forms enable row level security;
alter table public.referral_codes enable row level security;
alter table public.leads enable row level security;
alter table public.lead_activities enable row level security;
alter table public.email_templates enable row level security;

create policy lead_forms_all on public.lead_forms for all to authenticated
  using (private.has_permission(organization_id, 'leads.manage'))
  with check (private.has_permission(organization_id, 'leads.manage'));
create policy referral_codes_select on public.referral_codes for select to authenticated using (
  private.has_permission(organization_id, 'leads.manage') or (client_id is not null and private.is_own_client(client_id))
);
create policy referral_codes_write on public.referral_codes for all to authenticated
  using (private.has_permission(organization_id, 'leads.manage'))
  with check (private.has_permission(organization_id, 'leads.manage'));
create policy leads_all on public.leads for all to authenticated
  using (private.has_permission(organization_id, 'leads.manage'))
  with check (private.has_permission(organization_id, 'leads.manage'));
create policy lead_activities_select on public.lead_activities for select to authenticated using (private.has_permission(organization_id, 'leads.manage'));
create policy lead_activities_insert on public.lead_activities for insert to authenticated with check (
  private.has_permission(organization_id, 'leads.manage') and created_by = (select auth.uid()) and kind in ('note', 'email', 'call', 'meeting')
);
create policy lead_activities_delete on public.lead_activities for delete to authenticated using (
  private.has_permission(organization_id, 'leads.manage') and created_by = (select auth.uid()) and kind = 'note'
);
create policy email_templates_all on public.email_templates for all to authenticated
  using (private.is_org_staff(organization_id) and private.has_permission(organization_id, 'leads.manage'))
  with check (private.is_org_staff(organization_id) and private.has_permission(organization_id, 'leads.manage'));

-- Lead-Termine im Kalender: zusätzlich für das Team mit Lead-Recht sichtbar
create policy appointments_select_leads on public.appointments for select to authenticated using (
  lead_id is not null and private.has_permission(organization_id, 'leads.manage')
);

-- ---------------------------------------------------------------------
-- Öffentliche RPCs (anon)
-- ---------------------------------------------------------------------

-- Formular für die öffentliche Bewerbungsseite (nur aktive Formulare aktiver Organisationen)
create or replace function public.public_lead_form(p_org_slug text, p_form_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'organization', o.name, 'title', f.title, 'intro', f.intro, 'questions', f.questions,
    'waitlist', f.waitlist_only, 'booking', f.booking_type_id is not null and not f.waitlist_only, 'accent', o.accent_color, 'timezone', o.timezone)
  from public.lead_forms f
  join public.organizations o on o.id = f.organization_id and o.status = 'active'
  where o.slug = p_org_slug and f.slug = p_form_slug and f.is_active;
$$;

-- Aktive Formulare einer Organisation (für Empfehlungslinks und Übersichtsseite)
create or replace function public.public_lead_forms(p_org_slug text)
returns table (slug text, title text) language sql stable security definer set search_path = '' as $$
  select f.slug, f.title from public.lead_forms f
  join public.organizations o on o.id = f.organization_id and o.status = 'active'
  where o.slug = p_org_slug and f.is_active order by f.created_at limit 20;
$$;

-- Bewerbung einreichen. Validiert Pflichtfragen, Typen und Einwilligung. Gibt ggf. ein Buchungs-Token zurück.
create or replace function public.submit_lead(
  p_org_slug text, p_form_slug text, p_first_name text, p_last_name text, p_email text, p_phone text,
  p_answers jsonb, p_privacy_consent boolean, p_adult boolean, p_source text default null, p_referral text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_form public.lead_forms;
  v_q jsonb;
  v_val jsonb;
  v_clean jsonb := '{}'::jsonb;
  v_ref uuid;
  v_token text;
  v_id uuid := gen_random_uuid();
begin
  select f.* into v_form from public.lead_forms f join public.organizations o on o.id = f.organization_id and o.status = 'active'
  where o.slug = p_org_slug and f.slug = p_form_slug and f.is_active;
  if v_form.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not coalesce(p_privacy_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if not coalesce(p_adult, false) then raise exception 'adult_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 80 or char_length(coalesce(p_last_name, '')) > 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p_answers, '{}'::jsonb)) <> 'object' then raise exception 'invalid_answers' using errcode = '22023'; end if;
  -- Missbrauchsschutz zusätzlich zur IP-Drosselung der App (RPC ist direkt mit dem anon-Schlüssel erreichbar)
  if (select count(*) from public.leads l where l.organization_id = v_form.organization_id and l.email = lower(btrim(p_email))
        and l.created_at > now() - interval '24 hours') >= 3
     or (select count(*) from public.leads l where l.organization_id = v_form.organization_id and l.form_id is not null
        and l.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  for v_q in select * from jsonb_array_elements(v_form.questions) loop
    v_val := p_answers -> (v_q ->> 'key');
    if v_val is null or v_val = 'null'::jsonb or v_val = '""'::jsonb or v_val = '[]'::jsonb then
      if coalesce((v_q ->> 'required')::boolean, false) then raise exception 'answer_required:%', v_q ->> 'key' using errcode = '22023'; end if;
      continue;
    end if;
    if (v_q ->> 'kind') in ('short_text', 'long_text') and (jsonb_typeof(v_val) <> 'string' or char_length(v_val #>> '{}') > 4000) then
      raise exception 'answer_invalid:%', v_q ->> 'key' using errcode = '22023';
    elsif (v_q ->> 'kind') = 'number' and jsonb_typeof(v_val) <> 'number' then
      raise exception 'answer_invalid:%', v_q ->> 'key' using errcode = '22023';
    elsif (v_q ->> 'kind') = 'yes_no' and jsonb_typeof(v_val) <> 'boolean' then
      raise exception 'answer_invalid:%', v_q ->> 'key' using errcode = '22023';
    elsif (v_q ->> 'kind') = 'single_choice' and not ((v_q -> 'options') ? (v_val #>> '{}')) then
      raise exception 'answer_invalid:%', v_q ->> 'key' using errcode = '22023';
    elsif (v_q ->> 'kind') = 'multi_choice' and (jsonb_typeof(v_val) <> 'array' or exists (
      select 1 from jsonb_array_elements_text(v_val) x where not ((v_q -> 'options') ? x))) then
      raise exception 'answer_invalid:%', v_q ->> 'key' using errcode = '22023';
    end if;
    v_clean := v_clean || jsonb_build_object(v_q ->> 'key', v_val);
  end loop;

  if p_referral is not null and btrim(p_referral) <> '' then
    select id into v_ref from public.referral_codes where organization_id = v_form.organization_id and code = upper(btrim(p_referral)) and is_active;
  end if;
  if v_form.booking_type_id is not null and not v_form.waitlist_only then
    v_token := encode(extensions.gen_random_bytes(24), 'hex');
  end if;

  insert into public.leads (id, organization_id, form_id, status, first_name, last_name, email, phone, source, referral_code_id, answers,
                            privacy_consent_at, booking_token_hash, booking_token_expires_at)
  values (v_id, v_form.organization_id, v_form.id, case when v_form.waitlist_only then 'waitlist'::public.lead_status else 'new'::public.lead_status end,
          btrim(p_first_name), btrim(coalesce(p_last_name, '')), lower(btrim(p_email)), nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          coalesce(nullif(lower(regexp_replace(coalesce(p_source, ''), '[^a-zA-Z0-9_-]', '', 'g')), ''), case when v_ref is not null then 'referral' else 'form' end),
          v_ref, v_clean, now(),
          case when v_token is null then null else encode(extensions.digest(v_token, 'sha256'), 'hex') end,
          case when v_token is null then null else now() + interval '7 days' end);
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (v_form.organization_id, v_id, 'system', 'form_submitted');
  return jsonb_build_object('waitlist', v_form.waitlist_only, 'booking_token', v_token, 'success_text', v_form.success_text);
end $$;

create or replace function private.lead_by_token(p_token text)
returns public.leads language sql stable security definer set search_path = '' as $$
  select l.* from public.leads l
  where l.booking_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and l.booking_token_expires_at > now()
    and l.status in ('new', 'contacted');
$$;

-- Freie Zeiten für das Erstgespräch (nur mit gültigem Token)
create or replace function public.lead_available_slots(p_token text, p_from date, p_to date)
returns table (starts_at timestamptz, ends_at timestamptz) language plpgsql stable security definer set search_path = '' as $$
declare v_lead public.leads; v_form public.lead_forms;
begin
  v_lead := private.lead_by_token(p_token);
  if v_lead.id is null then raise exception 'token_invalid' using errcode = '42501'; end if;
  select * into v_form from public.lead_forms where id = v_lead.form_id;
  if v_form.booking_type_id is null then raise exception 'not_bookable' using errcode = '22023'; end if;
  return query select * from private.free_slots(v_form.booking_type_id, v_form.booking_host_id, p_from, p_to);
end $$;

create or replace function public.lead_book_call(p_token text, p_start timestamptz)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_lead public.leads; v_form public.lead_forms; v_type public.appointment_types;
begin
  v_lead := private.lead_by_token(p_token);
  if v_lead.id is null then raise exception 'token_invalid' using errcode = '42501'; end if;
  select * into v_form from public.lead_forms where id = v_lead.form_id;
  select * into v_type from public.appointment_types where id = v_form.booking_type_id and archived_at is null;
  if v_type.id is null then raise exception 'not_bookable' using errcode = '22023'; end if;
  if not exists (select 1 from private.free_slots(v_type.id, v_form.booking_host_id, (p_start at time zone 'UTC')::date - 1, (p_start at time zone 'UTC')::date + 1) s
                 where s.starts_at = p_start) then
    raise exception 'slot_unavailable' using errcode = '23P01';
  end if;
  insert into public.appointments (organization_id, type_id, kind, title, host_user_id, lead_id, starts_at, ends_at, buffer_min, location, location_detail)
  values (v_lead.organization_id, v_type.id, 'consultation', v_type.name || ' – ' || v_lead.first_name, v_form.booking_host_id, v_lead.id,
          p_start, p_start + make_interval(mins => v_type.duration_min), v_type.buffer_min, v_type.location, v_type.location_detail);
  -- Token einmalig: nach Buchung entwerten
  update public.leads set status = 'call_scheduled', booking_token_hash = null, booking_token_expires_at = null where id = v_lead.id;
  return p_start;
exception when exclusion_violation then
  raise exception 'slot_unavailable' using errcode = '23P01';
end $$;

-- Interessent → Kunde (legt Kundenakte an, übernimmt Kontaktdaten, markiert Lead als gewonnen)
create or replace function public.convert_lead(p_lead uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_lead public.leads; v_client uuid := gen_random_uuid(); v_member uuid;
begin
  select * into v_lead from public.leads where id = p_lead;
  if v_lead.id is null or not private.has_permission(v_lead.organization_id, 'leads.manage')
     or not private.has_permission(v_lead.organization_id, 'clients.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_lead.converted_client_id is not null then return v_lead.converted_client_id; end if;
  insert into public.clients (id, organization_id, first_name, last_name, email, phone, status, created_by)
  values (v_client, v_lead.organization_id, v_lead.first_name, v_lead.last_name, v_lead.email, v_lead.phone, 'onboarding', auth.uid());
  -- Aufrufenden Coach zuweisen, damit er die neue Akte sieht (sofern er nicht alle Kunden sieht)
  select id into v_member from public.organization_members where organization_id = v_lead.organization_id and user_id = auth.uid() and status = 'active';
  if not private.has_permission(v_lead.organization_id, 'clients.view_all') and v_member is not null then
    insert into public.coach_client_assignments (organization_id, client_id, member_id, is_primary) values (v_lead.organization_id, v_client, v_member, true);
  end if;
  update public.leads set status = 'won', converted_client_id = v_client where id = p_lead;
  insert into public.lead_activities (organization_id, lead_id, kind, body, created_by) values (v_lead.organization_id, p_lead, 'system', 'converted', auth.uid());
  perform private.write_audit(v_lead.organization_id, 'lead.converted', 'lead', p_lead::text, '{}'::jsonb);
  return v_client;
end $$;

-- Auswertung (Status, Quellen, Conversion) für das Team mit Lead-Recht
create or replace function public.lead_stats(p_org uuid, p_since date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.has_permission(p_org, 'leads.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  with l as (select * from public.leads where organization_id = p_org and created_at >= p_since)
  select jsonb_build_object(
    'total', (select count(*) from l),
    'won', (select count(*) from l where status = 'won'),
    'rejected', (select count(*) from l where status = 'rejected'),
    'byStatus', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from l group by status) s), '{}'::jsonb),
    'bySource', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'total', n, 'won', w) order by n desc)
                          from (select source, count(*) n, count(*) filter (where status = 'won') w from l group by source) s), '[]'::jsonb),
    'avgDaysToWin', (select round(avg(extract(epoch from (status_changed_at - created_at)) / 86400)::numeric, 1) from l where status = 'won')
  ) into r;
  return r;
end $$;

revoke execute on function public.public_lead_form(text, text) from public;
revoke execute on function public.public_lead_forms(text) from public;
grant execute on function public.public_lead_forms(text) to anon, authenticated;
revoke execute on function public.submit_lead(text, text, text, text, text, text, jsonb, boolean, boolean, text, text) from public;
revoke execute on function public.lead_available_slots(text, date, date) from public;
revoke execute on function public.lead_book_call(text, timestamptz) from public;
revoke execute on function public.convert_lead(uuid) from public, anon;
revoke execute on function public.lead_stats(uuid, date) from public, anon;
grant execute on function public.public_lead_form(text, text) to anon, authenticated;
grant execute on function public.submit_lead(text, text, text, text, text, text, jsonb, boolean, boolean, text, text) to anon, authenticated;
grant execute on function public.lead_available_slots(text, date, date) to anon, authenticated;
grant execute on function public.lead_book_call(text, timestamptz) to anon, authenticated;
grant execute on function public.convert_lead(uuid) to authenticated;
grant execute on function public.lead_stats(uuid, date) to authenticated;

grant execute on all functions in schema private to authenticated;
