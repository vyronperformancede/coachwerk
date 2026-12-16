-- Abbruch-Radar: Rohsignale je Kunde für die Risikobewertung (Bewertung selbst in src/lib/churn-radar.ts).
-- security invoker: Trainer sehen nur Kunden und Daten, die sie laut RLS ohnehin sehen dürfen.
create or replace function public.client_churn_signals(p_org uuid)
returns table (
  client_id uuid, first_name text, last_name text, status text, has_account boolean, client_locale text,
  created_at timestamptz, coaching_start date, last_activity_at timestamptz,
  checkins_due_28 int, checkins_missed_28 int,
  workouts_14 int, workouts_prev_28 int,
  nutrition_days_14 int, nutrition_days_prev_28 int,
  mood_avg_7 numeric, mood_count_7 int, mood_avg_prev_21 numeric,
  payment_issues int, last_rating numeric, contract_end date,
  last_staff_message_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  with d as (select (now() at time zone private.org_tz(p_org))::date as today)
  select c.id, c.first_name, c.last_name, c.status::text, c.user_id is not null,
    (select p.locale from public.profiles p where p.id = c.user_id),
    c.created_at, c.coaching_start, c.last_activity_at,
    (select count(*)::int from public.checkins k where k.client_id = c.id and k.due_date < d.today and k.due_date >= d.today - 28),
    (select count(*)::int from public.checkins k where k.client_id = c.id and k.status = 'open' and k.due_date < d.today and k.due_date >= d.today - 28),
    (select count(*)::int from public.workout_sessions w where w.client_id = c.id and w.status = 'completed' and w.started_at >= now() - interval '14 days'),
    (select count(*)::int from public.workout_sessions w where w.client_id = c.id and w.status = 'completed'
       and w.started_at >= now() - interval '42 days' and w.started_at < now() - interval '14 days'),
    (select count(distinct n.log_date)::int from public.nutrition_logs n where n.client_id = c.id and n.log_date > d.today - 14 and n.log_date <= d.today),
    (select count(distinct n.log_date)::int from public.nutrition_logs n where n.client_id = c.id and n.log_date > d.today - 42 and n.log_date <= d.today - 14),
    (select round(avg((coalesce(x.mood, x.energy) + coalesce(x.energy, x.mood)) / 2.0), 2) from public.daily_checks x
       where x.client_id = c.id and x.log_date > d.today - 7 and coalesce(x.mood, x.energy) is not null),
    (select count(*)::int from public.daily_checks x where x.client_id = c.id and x.log_date > d.today - 7 and coalesce(x.mood, x.energy) is not null),
    (select round(avg((coalesce(x.mood, x.energy) + coalesce(x.energy, x.mood)) / 2.0), 2) from public.daily_checks x
       where x.client_id = c.id and x.log_date > d.today - 28 and x.log_date <= d.today - 7 and coalesce(x.mood, x.energy) is not null),
    (select count(*)::int from public.coaching_payments pm where pm.client_id = c.id
       and (pm.status = 'failed' or (pm.status = 'open' and pm.due_date < d.today))),
    (select (r.answers ->> 'rating')::numeric from public.survey_requests r where r.client_id = c.id and r.responded_at is not null
       and r.answers ? 'rating' and r.responded_at >= now() - interval '90 days' order by r.responded_at desc limit 1),
    (select min(coalesce(ct.end_date, ct.min_term_end)) from public.coaching_contracts ct where ct.client_id = c.id and ct.status = 'active'
       and coalesce(ct.end_date, ct.min_term_end) >= d.today),
    (select max(m.created_at) from public.messages m join public.conversations cv on cv.id = m.conversation_id
       where cv.client_id = c.id and cv.kind = 'direct' and m.deleted_at is null and m.system_key is null
         and m.sender_id is not null and m.sender_id is distinct from c.user_id)
  from public.clients c cross join d
  where c.organization_id = p_org and private.is_org_staff(p_org)
    and c.status in ('active', 'onboarding') and c.archived_at is null;
$$;
revoke all on function public.client_churn_signals(uuid) from public, anon;
grant execute on function public.client_churn_signals(uuid) to authenticated;
