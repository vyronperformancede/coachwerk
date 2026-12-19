-- =====================================================================
-- Runde 4 (ohne laufende Kosten), Paket Coach:
--   * coach_feedback_settings: Bewertungs-Anfrage bei Meilensteinen und Zufriedenheits-Puls je Organisation
--   * review_milestone_log: welche Meilensteine pro Kunde schon eine Anfrage ausgelöst haben (je Art nur einmal)
--   * client_pulses: Zufriedenheits-Puls (0–10 + optionaler Kommentar), Antwort nur über RPC
--   * process_coach_feedback(): Job-Schritt (Service-Rolle)
-- =====================================================================

create table public.coach_feedback_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  review_enabled boolean not null default false,
  review_milestones text[] not null default array['goal', 'workouts_50', 'weeks_12']
    check (review_milestones <@ array['goal', 'workouts_50', 'weeks_12', 'weeks_26']),
  pulse_enabled boolean not null default false,
  pulse_weeks smallint not null default 8 check (pulse_weeks between 4 and 26),
  updated_at timestamptz not null default now()
);
create trigger coach_feedback_settings_touch before update on public.coach_feedback_settings for each row execute function private.touch_updated_at();
alter table public.coach_feedback_settings enable row level security;
create policy coach_feedback_settings_select on public.coach_feedback_settings for select to authenticated
  using (private.has_permission(organization_id, 'clients.manage'));
create policy coach_feedback_settings_insert on public.coach_feedback_settings for insert to authenticated
  with check (private.has_permission(organization_id, 'organization.manage'));
create policy coach_feedback_settings_update on public.coach_feedback_settings for update to authenticated
  using (private.has_permission(organization_id, 'organization.manage')) with check (private.has_permission(organization_id, 'organization.manage'));
grant select, insert, update on public.coach_feedback_settings to authenticated;

create table public.review_milestone_log (
  client_id uuid not null references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  milestone text not null check (milestone in ('goal', 'workouts_50', 'weeks_12', 'weeks_26')),
  result text not null check (char_length(result) <= 20),
  created_at timestamptz not null default now(),
  primary key (client_id, milestone)
);
alter table public.review_milestone_log enable row level security;
create policy review_milestone_log_select on public.review_milestone_log for select to authenticated using (private.can_staff_access_client(client_id));
grant select on public.review_milestone_log to authenticated;

create table public.client_pulses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  asked_at timestamptz not null default now(),
  score smallint check (score between 0 and 10),
  comment text check (char_length(comment) <= 500),
  answered_at timestamptz,
  check ((score is null) = (answered_at is null))
);
create index client_pulses_client_idx on public.client_pulses (client_id, asked_at desc);
create index client_pulses_org_idx on public.client_pulses (organization_id, answered_at desc);
alter table public.client_pulses enable row level security;
create policy client_pulses_select on public.client_pulses for select to authenticated
  using (private.is_own_client(client_id) or private.can_staff_access_client(client_id));
grant select on public.client_pulses to authenticated;

-- Kunde beantwortet die offene Puls-Frage (höchstens 14 Tage nach der Frage, nur einmal)
create or replace function public.answer_pulse(p_id uuid, p_score int, p_comment text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.client_pulses; v_comment text := nullif(btrim(coalesce(p_comment, '')), ''); v_uid uuid;
begin
  select * into v from public.client_pulses where id = p_id;
  if v.id is null or not private.is_own_client(v.client_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v.answered_at is not null or v.asked_at < now() - interval '14 days' then raise exception 'closed' using errcode = '22023'; end if;
  if p_score is null or p_score not between 0 and 10 then raise exception 'invalid_score' using errcode = '22023'; end if;
  if v_comment is not null and char_length(v_comment) > 500 then raise exception 'invalid_comment' using errcode = '22023'; end if;
  update public.client_pulses set score = p_score, comment = v_comment, answered_at = now() where id = p_id;
  -- Niedrige Bewertung: zuständige Coaches benachrichtigen (ohne Wert und Namen im Text)
  if p_score <= 6 then
    for v_uid in select private.coach_recipients(v.organization_id, v.client_id) loop
      perform private.notify(v_uid, v.organization_id, 'client', 'pulse.low', '{}'::jsonb, '/app/kundenbindung?tab=pulse', 'pulse-low:' || p_id::text);
    end loop;
  end if;
end $$;
revoke all on function public.answer_pulse(uuid, int, text) from public, anon;
grant execute on function public.answer_pulse(uuid, int, text) to authenticated;

-- Kunde schließt die Frage ohne Antwort (zählt als gefragt, kommt im nächsten Intervall wieder)
create or replace function public.skip_pulse(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.client_pulses;
begin
  select * into v from public.client_pulses where id = p_id;
  if v.id is null or not private.is_own_client(v.client_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.client_pulses set asked_at = least(asked_at, now() - interval '15 days') where id = p_id and answered_at is null;
end $$;
revoke all on function public.skip_pulse(uuid) from public, anon;
grant execute on function public.skip_pulse(uuid) to authenticated;

-- Job: Meilenstein-Anfragen und Puls-Fragen (Service-Rolle, idempotent)
create or replace function public.process_coach_feedback(p_limit int default 300)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_client public.clients; v_res text; n_review int := 0; n_pulse int := 0;
begin
  -- Bewertungs-Anfragen bei Meilensteinen
  for r in
    select c.id as client_id, s.organization_id, m.milestone
    from public.coach_feedback_settings s
    join public.organizations o on o.id = s.organization_id and o.kind <> 'personal'
    join public.clients c on c.organization_id = s.organization_id and c.status = 'active' and c.user_id is not null and c.archived_at is null and not c.is_demo
    cross join lateral unnest(s.review_milestones) as m(milestone)
    where s.review_enabled
      and not exists (select 1 from public.review_milestone_log l where l.client_id = c.id and l.milestone = m.milestone)
      and not exists (select 1 from public.client_testimonials t where t.client_id = c.id and t.status in ('pending', 'published', 'hidden'))
      and case m.milestone
        when 'goal' then exists (select 1 from public.goals g where g.client_id = c.id and g.status = 'achieved' and g.updated_at > now() - interval '14 days')
        when 'workouts_50' then (select count(*) from public.workout_sessions w where w.client_id = c.id and w.status = 'completed') >= 50
        when 'weeks_12' then coalesce(c.coaching_start, c.created_at::date) <= current_date - 84
        when 'weeks_26' then coalesce(c.coaching_start, c.created_at::date) <= current_date - 182
        else false end
    limit p_limit
  loop
    select * into v_client from public.clients where id = r.client_id;
    v_res := private.request_testimonial_core(v_client, null);
    insert into public.review_milestone_log (client_id, organization_id, milestone, result) values (r.client_id, r.organization_id, r.milestone, left(v_res, 20))
      on conflict do nothing;
    if v_res = 'requested' then n_review := n_review + 1; end if;
  end loop;

  -- Zufriedenheits-Puls: ab 14 Tagen Betreuung, dann alle pulse_weeks Wochen
  for r in
    select c.id as client_id, c.user_id, s.organization_id
    from public.coach_feedback_settings s
    join public.organizations o on o.id = s.organization_id and o.kind <> 'personal'
    join public.clients c on c.organization_id = s.organization_id and c.status = 'active' and c.user_id is not null and c.archived_at is null and not c.is_demo
    where s.pulse_enabled
      and coalesce(c.coaching_start, c.created_at::date) <= current_date - 14
      and not exists (select 1 from public.client_pulses p where p.client_id = c.id and p.asked_at > now() - make_interval(days => s.pulse_weeks * 7))
    limit p_limit
  loop
    insert into public.client_pulses (organization_id, client_id) values (r.organization_id, r.client_id);
    perform private.notify(r.user_id, r.organization_id, 'client', 'pulse.asked', '{}'::jsonb, '/kunde', 'pulse:' || r.client_id::text || ':' || to_char(now(), 'YYYY-MM-DD'));
    n_pulse := n_pulse + 1;
  end loop;
  return jsonb_build_object('reviews', n_review, 'pulses', n_pulse);
end $$;
revoke all on function public.process_coach_feedback(int) from public, anon, authenticated;
grant execute on function public.process_coach_feedback(int) to service_role;
