-- Phase 33: Coach-Dashboard – weitere Kennzahlen und persönliche Widget-Anordnung.
-- Kennzahlen laufen als SECURITY INVOKER: es zählt nur, was die Person per RLS sehen darf
-- (zugewiesene Kunden, Umsätze nur mit payments.view).

alter table public.profiles add column dashboard_widgets text[]
  check (dashboard_widgets is null or cardinality(dashboard_widgets) = 0
         or (cardinality(dashboard_widgets) <= 40 and array_to_string(dashboard_widgets, ',') ~ '^[A-Za-z_]{1,40}(,[A-Za-z_]{1,40})*$'));

create or replace function public.coach_dashboard_extra(p_org uuid, p_days int)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with params as (select greatest(1, least(coalesce(p_days, 30), 366)) as days, (now() at time zone 'UTC')::date as today)
  select jsonb_build_object(
    'openCheckins', (select count(*) from public.checkins k where k.organization_id = p_org and k.status = 'open'),
    'overdueCheckins', (select count(*) from public.checkins k, params where k.organization_id = p_org and k.status = 'open' and k.due_date < params.today),
    'reviewCheckins', (select count(*) from public.checkins k where k.organization_id = p_org and k.status = 'submitted'),
    'sessions', (select count(*) from public.workout_sessions w, params where w.organization_id = p_org and w.status = 'completed'
                   and w.finished_at >= now() - make_interval(days => params.days)),
    'sessionsToday', (select count(*) from public.workout_sessions w where w.organization_id = p_org and w.status = 'completed' and w.finished_at >= date_trunc('day', now())),
    'newClients', (select count(*) from public.clients c, params where c.organization_id = p_org and c.created_at >= now() - make_interval(days => params.days)),
    'cancellations', (select count(*) from public.client_status_events e, params where e.organization_id = p_org and e.to_status = 'cancelled'
                   and e.changed_at >= now() - make_interval(days => params.days)),
    'revenueCents', (select coalesce(sum(p.amount_cents - p.refunded_cents), 0) from public.coaching_payments p, params where p.organization_id = p_org
                   and p.status in ('paid', 'partially_refunded') and p.paid_at >= now() - make_interval(days => params.days)),
    'openPayments', (select count(*) from public.coaching_payments p where p.organization_id = p_org and p.status = 'open'),
    'failedPayments', (select count(*) from public.coaching_payments p where p.organization_id = p_org and p.status = 'failed'),
    'canSeePayments', private.has_permission(p_org, 'payments.view')
  );
$$;
revoke execute on function public.coach_dashboard_extra(uuid, int) from public, anon;
grant execute on function public.coach_dashboard_extra(uuid, int) to authenticated;
