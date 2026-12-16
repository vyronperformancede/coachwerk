-- Lead-Quiz auf der öffentlichen Coach-Website (/coach/<slug>/quiz)
-- * Interessenten beantworten 6 feste Fragen (Ziel, Erfahrung, Trainingstage, Ort, größte Hürde, Start) und sehen sofort
--   eine regelbasierte Plan-Vorschau (keine KI, nichts gespeichert, solange sie keine Anfrage senden).
-- * Erst mit Kontaktdaten + Datenschutz-Einwilligung entsteht ein Interessent im CRM (Quelle „quiz“). Bewertung
--   (heiß/warm/kalt) berechnet die App aus den gespeicherten Antworten, damit sie nicht von außen setzbar ist.
-- * Einstellungen pflegt das Team mit organization.manage; sichtbar nur bei veröffentlichter Website und Tarif-Funktion crm.

create table public.lead_quizzes (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default false,
  headline text check (char_length(headline) <= 120),
  intro text check (char_length(intro) <= 600),
  updated_at timestamptz not null default now()
);
create trigger lead_quizzes_touch before update on public.lead_quizzes for each row execute function private.touch_updated_at();
create trigger lead_quizzes_protect before update on public.lead_quizzes for each row execute function private.protect_columns('organization_id');
create trigger lead_quizzes_demo_guard before insert or update on public.lead_quizzes for each row execute function private.block_demo_session();

alter table public.lead_quizzes enable row level security;
create policy lead_quizzes_staff_select on public.lead_quizzes for select to authenticated using (private.is_org_staff(organization_id));
create policy lead_quizzes_insert on public.lead_quizzes for insert to authenticated with check (private.has_permission(organization_id, 'organization.manage'));
create policy lead_quizzes_update on public.lead_quizzes for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
grant select, insert, update on public.lead_quizzes to authenticated;

-- Öffentliche Quiz-Daten (nur Texte; null, wenn Quiz aus, Website unveröffentlicht oder Tarif ohne CRM)
create or replace function public.public_lead_quiz(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('headline', q.headline, 'intro', q.intro)
  from public.organizations o
  join public.coach_sites s on s.organization_id = o.id and s.published
  join public.lead_quizzes q on q.organization_id = o.id and q.enabled
  where o.slug = p_slug and o.status = 'active' and private.org_has_feature(o.id, 'crm');
$$;
revoke execute on function public.public_lead_quiz(text) from public;
grant execute on function public.public_lead_quiz(text) to anon, authenticated;

-- Feste Antwortmöglichkeiten (Schlüssel, Übersetzung in der App); fehlende Antworten = ungültig
create or replace function private.lead_quiz_valid(p_answers jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_answers) = 'object'
    and (p_answers ->> 'goal') = any (array['fat_loss', 'muscle_gain', 'fitness', 'health', 'performance'])
    and (p_answers ->> 'level') = any (array['beginner', 'intermediate', 'advanced'])
    and (p_answers ->> 'days') = any (array['2', '3', '4', '5'])
    and (p_answers ->> 'place') = any (array['gym', 'home', 'outdoor'])
    and (p_answers ->> 'obstacle') = any (array['time', 'motivation', 'nutrition', 'knowledge'])
    and (p_answers ->> 'start') = any (array['now', 'month', 'later']), false);
$$;

-- Quiz absenden → Interessent (Quelle „quiz“) + Hinweis an das Team mit Lead-Recht
create or replace function public.submit_lead_quiz(
  p_slug text, p_first_name text, p_last_name text, p_email text, p_phone text, p_answers jsonb, p_message text, p_privacy_consent boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_id uuid := gen_random_uuid(); m record; v_answers jsonb;
begin
  select o.id into v_org from public.organizations o
  join public.coach_sites s on s.organization_id = o.id and s.published
  join public.lead_quizzes q on q.organization_id = o.id and q.enabled
  where o.slug = p_slug and o.status = 'active' and private.org_has_feature(o.id, 'crm');
  if v_org is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not coalesce(p_privacy_consent, false) then raise exception 'consent_required' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_first_name)), 0) not between 1 and 80 or char_length(coalesce(p_last_name, '')) > 80 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 200 then raise exception 'invalid_email' using errcode = '22023'; end if;
  if char_length(coalesce(p_phone, '')) > 40 or char_length(coalesce(p_message, '')) > 1000 then raise exception 'invalid_input' using errcode = '22023'; end if;
  if not private.lead_quiz_valid(p_answers) then raise exception 'invalid_answers' using errcode = '22023'; end if;
  if (select count(*) from public.leads l where l.organization_id = v_org and l.email = lower(btrim(p_email)) and l.created_at > now() - interval '24 hours') >= 3
     or (select count(*) from public.leads l where l.organization_id = v_org and l.source = 'quiz' and l.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  -- Nur die bekannten Schlüssel übernehmen (keine fremden Felder im CRM)
  v_answers := jsonb_build_object('quiz_goal', p_answers ->> 'goal', 'quiz_level', p_answers ->> 'level', 'quiz_days', p_answers ->> 'days',
    'quiz_place', p_answers ->> 'place', 'quiz_obstacle', p_answers ->> 'obstacle', 'quiz_start', p_answers ->> 'start');
  if coalesce(btrim(p_message), '') <> '' then v_answers := v_answers || jsonb_build_object('message', btrim(p_message)); end if;
  insert into public.leads (id, organization_id, status, first_name, last_name, email, phone, source, answers, privacy_consent_at)
  values (v_id, v_org, 'new', btrim(p_first_name), btrim(coalesce(p_last_name, '')), lower(btrim(p_email)), nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          'quiz', v_answers, now());
  insert into public.lead_activities (organization_id, lead_id, kind, body) values (v_org, v_id, 'system', 'quiz_submitted');
  for m in select om.user_id, om.role from public.organization_members om
           where om.organization_id = v_org and om.status = 'active' and om.role not in ('client', 'prospect') loop
    if m.role = 'owner' or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'leads.manage') then
      perform private.notify(m.user_id, v_org, 'client', 'coach.quiz_lead', '{}'::jsonb, '/app/interessenten/' || v_id, 'quiz:' || v_id);
    end if;
  end loop;
end $$;
revoke execute on function public.submit_lead_quiz(text, text, text, text, text, jsonb, text, boolean) from public;
grant execute on function public.submit_lead_quiz(text, text, text, text, text, jsonb, text, boolean) to anon, authenticated;
revoke all on function private.lead_quiz_valid(jsonb) from public, anon;
