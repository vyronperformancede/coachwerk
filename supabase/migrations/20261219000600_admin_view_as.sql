-- Super-Admin: „Ansicht wechseln“ – mit dem eigenen Admin-Konto als Coach, Klient oder Selbst-Tracker in einem
-- beliebigen Tarif durch die App gehen, ohne sich mit anderen Konten anzumelden.
-- Dafür bekommt jeder Plattform-Admin bis zu drei eigene Test-Bereiche (is_demo, zählen nicht in Statistiken):
--   av-coach-<id>  Coach-Organisation, Admin ist Inhaber
--   av-client-<id> Coach-Organisation ohne Team, Admin ist dort Kunde (eigene Organisation, weil eine Person
--                  je Organisation nur eine Rolle haben kann)
--   av-self-<id>   persönlicher Bereich, Admin ist Selbst-Tracker
-- Der Tarif wird als manuelle Vergabe gesetzt (kein Stripe, kein Umsatz); „trial“ = Testphase, „none“ = ohne Tarif.

create or replace function public.admin_view_as(p_role text, p_plan text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_slug text;
  v_kind text;
  v_org uuid;
  v_plan uuid;
  v_profile public.profiles;
  v_email text;
  v_name text;
  v_cfg jsonb;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('coach', 'client', 'self') then raise exception 'invalid_role' using errcode = '22023'; end if;
  v_kind := case when p_role = 'self' then 'personal' else 'coach' end;
  v_slug := 'av-' || p_role || '-' || substr(replace(v_uid::text, '-', ''), 1, 12);

  -- Tarif prüfen (passend zur Zielgruppe)
  if p_plan not in ('trial', 'none') then
    select id into v_plan from public.subscription_plans
    where key = p_plan and archived_at is null and audience = case when v_kind = 'personal' then 'consumer' else 'coach' end;
    if v_plan is null then raise exception 'invalid_plan' using errcode = '22023'; end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_slug, 78));
  select id into v_org from public.organizations where slug = v_slug;

  if v_org is null then
    select * into v_profile from public.profiles where id = v_uid;
    select email into v_email from auth.users where id = v_uid;
    v_name := coalesce(nullif(btrim(v_profile.full_name), ''), 'Admin');
    v_org := gen_random_uuid();
    insert into public.organizations (id, name, slug, kind, is_demo, timezone, locale, created_by, onboarding_completed_at)
    values (v_org,
            case p_role when 'coach' then 'Test-Coach (Admin-Ansicht)' when 'client' then 'Test-Coaching (Admin-Ansicht)' else left(v_name, 120) end,
            v_slug, v_kind, true, coalesce(v_profile.timezone, 'Europe/Berlin'),
            case when v_profile.locale in ('de', 'en') then v_profile.locale else 'de' end, v_uid, now());
    insert into public.organization_members (organization_id, user_id, role)
    values (v_org, v_uid, case when p_role = 'coach' then 'owner' else 'client' end::public.org_role);
    if p_role <> 'coach' then
      insert into public.clients (organization_id, user_id, status, first_name, last_name, email, coaching_start, created_by)
      values (v_org, v_uid, 'active', left(coalesce(nullif(split_part(v_name, ' ', 1), ''), 'Admin'), 80),
              left(btrim(substr(v_name, length(split_part(v_name, ' ', 1)) + 1)), 80), v_email, current_date, v_uid);
    end if;
  end if;

  -- Tarif setzen (die Test-Bereiche haben nie ein Stripe-Abo)
  if p_plan = 'trial' then
    select value into v_cfg from public.system_settings where key = case when v_kind = 'personal' then 'billing.consumer_trial' else 'billing.trial' end;
    select id into v_plan from public.subscription_plans
    where key = coalesce(v_cfg ->> 'plan', case when v_kind = 'personal' then 'consumer_basic' else 'business' end);
  elsif p_plan = 'none' then
    select plan_id into v_plan from public.subscriptions where organization_id = v_org;
    if v_plan is null then
      select id into v_plan from public.subscription_plans
      where audience = case when v_kind = 'personal' then 'consumer' else 'coach' end and archived_at is null order by sort limit 1;
    end if;
  end if;

  insert into public.subscriptions (organization_id, plan_id, status, interval, manual_grant, manual_until, manual_note, trial_end,
                                    current_period_end, cancel_at_period_end, canceled_at, stripe_event_created)
  values (v_org, v_plan,
          case p_plan when 'trial' then 'trialing' when 'none' then 'canceled' else 'active' end::public.subscription_status,
          null, p_plan not in ('trial', 'none'), null, 'Admin-Ansicht',
          case when p_plan = 'trial' then now() + make_interval(days => coalesce((v_cfg ->> 'days')::int, 7)) end,
          null, false, case when p_plan = 'none' then now() end, now())
  on conflict (organization_id) do update set
    plan_id = excluded.plan_id, status = excluded.status, interval = null, manual_grant = excluded.manual_grant, manual_until = null,
    manual_note = excluded.manual_note, trial_end = excluded.trial_end, current_period_end = null, cancel_at_period_end = false,
    canceled_at = excluded.canceled_at, stripe_event_created = now();

  perform private.write_audit(v_org, 'admin.view_as', 'organization', v_org::text, jsonb_build_object('role', p_role, 'plan', p_plan));
  return v_org;
end $$;

revoke all on function public.admin_view_as(text, text) from public, anon;
grant execute on function public.admin_view_as(text, text) to authenticated;
