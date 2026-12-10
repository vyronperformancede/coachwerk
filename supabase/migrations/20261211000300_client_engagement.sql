-- Kundenbindung (§19): letzte dokumentierte Aktivität je Kunde und Übersicht für Coaches.
-- Behebt zugleich, dass clients.last_activity_at bisher nie gesetzt wurde (Automatisierung „Kunde inaktiv“).

create or replace function private.touch_client_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.clients set last_activity_at = now()
  where id = new.client_id and (last_activity_at is null or last_activity_at < now() - interval '1 hour');
  return new;
end $$;

create trigger workout_sessions_activity after insert on public.workout_sessions for each row execute function private.touch_client_activity();
create trigger nutrition_logs_activity after insert on public.nutrition_logs for each row execute function private.touch_client_activity();
create trigger habit_logs_activity after insert on public.habit_logs for each row execute function private.touch_client_activity();
create trigger activities_activity after insert on public.activities for each row execute function private.touch_client_activity();
create trigger body_measurements_activity after insert on public.body_measurements for each row execute function private.touch_client_activity();
create trigger checkins_activity after update of submitted_at on public.checkins for each row
  when (new.submitted_at is not null and old.submitted_at is null) execute function private.touch_client_activity();

-- Bestand nachtragen (letzte bekannte Aktivität aus den Protokollen)
update public.clients c set last_activity_at = x.at
from (
  select client_id, max(at) as at from (
    select client_id, max(started_at) as at from public.workout_sessions group by client_id
    union all select client_id, max(created_at) from public.nutrition_logs group by client_id
    union all select client_id, max(submitted_at) from public.checkins where submitted_at is not null group by client_id
    union all select client_id, max(created_at) from public.body_measurements group by client_id
  ) s group by client_id
) x where x.client_id = c.id and c.last_activity_at is null;

-- Übersicht je Kunde (security invoker: RLS bestimmt die sichtbaren Kunden und Daten)
create or replace function public.client_engagement(p_org uuid)
returns table (client_id uuid, first_name text, last_name text, status text, last_activity_at timestamptz,
  open_checkins int, overdue_checkins int, contract_end date, follow_up_at date, coaching_end date,
  last_rating numeric, surveys_open int)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.first_name, c.last_name, c.status::text, c.last_activity_at,
    (select count(*)::int from public.checkins k where k.client_id = c.id and k.status = 'open'),
    (select count(*)::int from public.checkins k where k.client_id = c.id and k.status = 'open' and k.due_date < (now() at time zone private.org_tz(p_org))::date),
    (select min(coalesce(ct.end_date, ct.min_term_end)) from public.coaching_contracts ct where ct.client_id = c.id and ct.status = 'active' and coalesce(ct.end_date, ct.min_term_end) is not null),
    c.follow_up_at, c.coaching_end,
    (select (r.answers ->> 'rating')::numeric from public.survey_requests r where r.client_id = c.id and r.responded_at is not null and r.answers ? 'rating' order by r.responded_at desc limit 1),
    (select count(*)::int from public.survey_requests r where r.client_id = c.id and r.responded_at is null and r.declined_at is null)
  from public.clients c
  where c.organization_id = p_org and c.status in ('active', 'paused', 'onboarding') and c.archived_at is null;
$$;
revoke all on function public.client_engagement(uuid) from public, anon;
grant execute on function public.client_engagement(uuid) to authenticated;
grant execute on all functions in schema private to authenticated;
