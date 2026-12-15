-- Automatische Kundennachrichten in der Sprache der Kundin/des Kunden (Entscheidung des Inhabers 2026-12-13).
-- Unveränderte Standardtexte der System-Automatisierungen werden beim Versand übersetzt; von Coaches
-- geänderte Texte gehen unverändert raus (sie hat der Coach selbst formuliert). E-Mails tragen die Sprache
-- der Empfängerin, damit auch Betreff und Rahmen passen.

create table private.automation_template_i18n (
  de text primary key,
  en text not null,
  tr text not null
);
insert into private.automation_template_i18n (de, en, tr) values
    ('Hallo {vorname}, schön, dass du dabei bist! Dein Coaching-Team von {organisation} meldet sich in Kürze bei dir.', 'Hi {vorname}, great to have you on board! Your coaching team at {organisation} will be in touch shortly.', 'Merhaba {vorname}, aramızda olduğun için çok mutluyuz! {organisation} koçluk ekibin kısa süre içinde seninle iletişime geçecek.'),
    ('Hallo {vorname}, dein Coaching ist abgeschlossen. Wir freuen uns über dein Feedback – antworte einfach auf diese Nachricht.', 'Hi {vorname}, your coaching is complete. We would love your feedback – just reply to this message.', 'Merhaba {vorname}, koçluğun tamamlandı. Geri bildirimini çok isteriz – bu mesaja yanıt vermen yeterli.'),
    ('Alles Gute zum Geburtstag, {vorname}! Wir wünschen dir ein starkes neues Lebensjahr – dein Team von {organisation}.', 'Happy birthday, {vorname}! Wishing you a strong new year of life – your team at {organisation}.', 'Doğum günün kutlu olsun, {vorname}! Sana güçlü bir yeni yaş diliyoruz – {organisation} ekibin.'),
    ('Hallo {vorname}, heute vor {jahre} Jahr(en) haben wir gemeinsam gestartet. Danke für dein Vertrauen – auf das nächste Jahr! Dein Team von {organisation}.', 'Hi {vorname}, {jahre} year(s) ago today we started together. Thank you for your trust – here is to the next year! Your team at {organisation}.', 'Merhaba {vorname}, bugün birlikte başlayalı {jahre} yıl oldu. Güvenin için teşekkürler – nice yıllara! {organisation} ekibin.');

create or replace function private.localized_automation_template(p_template text, p_locale text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case p_locale when 'en' then t.en when 'tr' then t.tr end
       from private.automation_template_i18n t where t.de = btrim(p_template)),
    p_template);
$$;
revoke all on function private.localized_automation_template(text, text) from public, anon, authenticated;

create or replace function private.execute_automation_run(p_run public.automation_runs)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_auto public.automations; v_client public.clients; v_org public.organizations; a jsonb; v_done jsonb := coalesce(p_run.result -> 'actions', '[]'::jsonb);
  v_type text := p_run.trigger::text; v_link text; v_params jsonb; v_date text; v_conv uuid; v_uid uuid; v_tz text;
  v_cat text; v_assignee uuid; i int; n int; c jsonb; v_years int; v_res text; v_locale text := 'de';
begin
  select * into v_auto from public.automations where id = p_run.automation_id;
  if v_auto.id is null or not v_auto.enabled then return jsonb_build_object('skipped', 'disabled'); end if;
  select * into v_org from public.organizations where id = p_run.organization_id;
  if p_run.client_id is not null then select * into v_client from public.clients where id = p_run.client_id; end if;
  -- Sprache der Kundin/des Kunden (Entscheidung des Inhabers 2026-12-13: Nachrichten in Kundensprache)
  if v_client.user_id is not null then select coalesce(p.locale, 'de') into v_locale from public.profiles p where p.id = v_client.user_id; end if;
  if v_locale is null or v_locale not in ('de', 'en', 'tr') then v_locale := 'de'; end if;
  v_tz := coalesce(v_org.timezone, 'Europe/Berlin');

  -- Gegenstand prüfen (inzwischen erledigt → überspringen) und Kontext bestimmen
  case p_run.trigger
    when 'checkin_due', 'checkin_overdue' then
      if not exists (select 1 from public.checkins where id = p_run.subject_id and status = 'open') then return jsonb_build_object('skipped', 'resolved'); end if;
      select to_char(due_date, 'YYYY-MM-DD') into v_date from public.checkins where id = p_run.subject_id;
      v_cat := 'checkin';
    when 'appointment_upcoming' then
      if not exists (select 1 from public.appointments where id = p_run.subject_id and status = 'scheduled' and starts_at > now()) then return jsonb_build_object('skipped', 'resolved'); end if;
      select to_char(starts_at at time zone v_tz, 'YYYY-MM-DD HH24:MI') into v_date from public.appointments where id = p_run.subject_id;
      v_cat := 'appointment';
    when 'invitation_pending' then
      if not exists (select 1 from public.invitations where id = p_run.subject_id and accepted_at is null and revoked_at is null) then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    when 'contract_ending' then
      select to_char(coalesce(case when status = 'cancelled' then cancel_effective_date end, end_date), 'YYYY-MM-DD') into v_date from public.coaching_contracts where id = p_run.subject_id;
      v_cat := 'contract';
    when 'payment_failed' then
      if not exists (select 1 from public.coaching_payments where id = p_run.subject_id and status = 'failed') then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'payment';
    when 'plan_assigned', 'plan_starts' then
      if not exists (select 1 from public.program_assignments where id = p_run.subject_id and status in ('scheduled', 'active')) then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'training';
    when 'client_birthday' then
      if v_client.id is null or v_client.birth_date is null then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    when 'coaching_anniversary' then
      v_years := extract(year from age((now() at time zone v_tz)::date, coalesce(v_client.coaching_start, (v_client.created_at at time zone v_tz)::date)))::int;
      if v_client.id is null or v_years < 1 then return jsonb_build_object('skipped', 'resolved'); end if;
      v_cat := 'client';
    else
      v_cat := 'client';
  end case;

  v_params := jsonb_build_object('name', case when v_client.id is not null then btrim(v_client.first_name || ' ' || coalesce(v_client.last_name, '')) end, 'date', v_date) || case when v_years is not null then jsonb_build_object('years', v_years) else '{}'::jsonb end;
  v_link := case p_run.trigger
    when 'checkin_due' then '/kunde/check-ins'
    when 'appointment_upcoming' then '/kunde/kalender'
    when 'plan_assigned' then '/kunde/training'
    when 'plan_starts' then '/kunde/training'
    else null end;

  -- Bedingungen (alle müssen erfüllt sein); werden bei jeder Fortsetzung erneut geprüft
  for c in select * from jsonb_array_elements(coalesce(v_auto.conditions, '[]'::jsonb)) loop
    if not private.automation_condition_ok(c, v_client) then
      return jsonb_build_object('skipped', 'conditions', 'actions', v_done);
    end if;
  end loop;

  n := jsonb_array_length(v_auto.actions);
  for i in coalesce(p_run.next_step, 0) .. n - 1 loop
    a := v_auto.actions -> i;
    if coalesce((a ->> 'enabled')::boolean, true) = false then continue; end if;
    -- Bedingter Schritt (Verzweigung): nur ausführen, wenn die Schritt-Bedingung zutrifft
    if a ? 'when' and not private.automation_condition_ok(a -> 'when', v_client) then
      v_done := v_done || to_jsonb((a ->> 'type') || ':condition'); continue;
    end if;
    if (a ->> 'type') = 'wait' then
      return jsonb_build_object('waiting', now() + make_interval(hours => (a ->> 'hours')::int), 'next_step', i + 1, 'actions', v_done || '"wait"'::jsonb);
    end if;
    case a ->> 'type'
      when 'notify_client' then
        if v_client.user_id is null then v_done := v_done || '"notify_client:no_account"'::jsonb; continue; end if;
        perform private.notify(v_client.user_id, p_run.organization_id, v_cat, 'client.' || v_type, v_params - 'name', v_link, 'run:' || p_run.id || ':' || i);
        v_done := v_done || '"notify_client"'::jsonb;
      when 'notify_coach' then
        for v_uid in select private.coach_recipients(p_run.organization_id, p_run.client_id) loop
          perform private.notify(v_uid, p_run.organization_id, v_cat, 'coach.' || v_type, v_params,
            case when p_run.trigger = 'payment_failed' then '/app/zahlungen/' || p_run.subject_id
                 when p_run.trigger = 'contract_ending' then '/app/vertraege/' || p_run.subject_id
                 when p_run.trigger in ('checkin_overdue', 'checkin_due') then '/app/check-ins/' || p_run.subject_id
                 when p_run.client_id is not null then '/app/kunden/' || p_run.client_id end,
            'run:' || p_run.id || ':' || i);
        end loop;
        v_done := v_done || '"notify_coach"'::jsonb;
      when 'message_client' then
        v_conv := case when v_client.id is not null then private.automation_conversation(v_client) end;
        if v_conv is null then v_done := v_done || '"message_client:no_account"'::jsonb; continue; end if;
        insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, system_key)
        values (gen_random_uuid(), v_conv, p_run.organization_id, null, 'system', replace(private.render_template(private.localized_automation_template(a ->> 'template', v_locale), v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')), 'automation');
        v_done := v_done || '"message_client"'::jsonb;
      when 'email_client' then
        if v_client.user_id is null then v_done := v_done || '"email_client:no_account"'::jsonb; continue; end if;
        insert into public.email_outbox (organization_id, run_id, to_user_id, locale, subject_key, subject_params, body)
        values (p_run.organization_id, p_run.id, v_client.user_id, v_locale, 'emails.automation.subject', jsonb_build_object('organization', v_org.name),
          replace(private.render_template(private.localized_automation_template(a ->> 'template', v_locale), v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')));
        v_done := v_done || '"email_client"'::jsonb;
      when 'create_task' then
        select m.user_id into v_assignee from public.coach_client_assignments x
          join public.organization_members m on m.id = x.member_id and m.status = 'active'
          where p_run.client_id is not null and x.client_id = p_run.client_id order by x.is_primary desc limit 1;
        insert into public.tasks (organization_id, client_id, assignee_user_id, audience, title, due_at, source_type, source_id)
        values (p_run.organization_id, p_run.client_id, v_assignee, 'team', replace(private.render_template(a ->> 'title', v_client, v_org, v_date), '{jahre}', coalesce(v_years::text, '')),
          now() + make_interval(days => coalesce((a ->> 'dueDays')::int, 0)), 'automation', p_run.automation_id);
        v_done := v_done || '"create_task"'::jsonb;
      when 'request_testimonial' then
        if v_client.id is null then v_done := v_done || '"request_testimonial:no_client"'::jsonb; continue; end if;
        v_res := private.request_testimonial_core(v_client, null);
        v_done := v_done || to_jsonb('request_testimonial' || case when v_res = 'requested' then '' else ':' || v_res end);
      else null;
    end case;
  end loop;
  return jsonb_build_object('actions', v_done);
end $$;


