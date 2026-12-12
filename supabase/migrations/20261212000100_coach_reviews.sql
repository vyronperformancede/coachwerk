-- Coach-Marktplatz: Bewertungen von Coaches (Backlog vom 12.12.2026).
-- * Bewerten darf nur, wer über „Coach finden“ tatsächlich von diesem Coach betreut wurde:
--   Anfrage im Status linked (seit mindestens 14 Tagen) oder ended (bis 12 Monate nach Ende). Je Betreuung eine Bewertung.
-- * Sterne (1–5) und optional ein Text. Name wird als „Vorname N.“ gezeigt oder auf Wunsch gar nicht.
-- * Jede Bewertung (auch jede Änderung) wird vom Super-Admin vor der Veröffentlichung geprüft. Negative Sterne sind
--   kein Ablehnungsgrund (§ 5 / § 5b Abs. 3 UWG, Anhang Nr. 23b/23c); abgelehnt werden nur rechtswidrige oder
--   richtlinienwidrige Inhalte, mit Begründung an die bewertende Person (Art. 17 DSA).
-- * Der Coach kann einmal öffentlich antworten und eine Bewertung melden, aber nichts löschen oder verbergen.
-- * Die bewertende Person bleibt für andere Nutzer anonym, wenn sie das wählt; der Coach sieht keine Nutzer-ID.

create table public.coach_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  request_id uuid not null unique references public.coach_requests (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1500 and body !~ '[<>]'),
  show_name boolean not null default true,
  display_name text check (char_length(display_name) <= 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'removed')),
  moderation_note text check (char_length(moderation_note) <= 1000),
  moderated_at timestamptz,
  moderated_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  coaching_from date,
  coaching_until date,
  reply text check (char_length(reply) <= 1000 and reply !~ '[<>]'),
  reply_at timestamptz,
  reply_by uuid references auth.users (id) on delete set null,
  reported_at timestamptz,
  report_reason text check (char_length(report_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index coach_reviews_org_idx on public.coach_reviews (organization_id, status, published_at desc);
create index coach_reviews_queue_idx on public.coach_reviews (status, updated_at) where status = 'pending' or reported_at is not null;
create trigger coach_reviews_touch before update on public.coach_reviews for each row execute function private.touch_updated_at();

alter table public.coach_reviews enable row level security;
-- Lesen: die bewertende Person (eigene) und der Super-Admin. Coaches und andere Nutzer nur über die RPCs unten
-- (ohne Nutzer-ID). Schreiben ausschließlich über RPCs.
create policy coach_reviews_select on public.coach_reviews for select to authenticated
  using (author_id = (select auth.uid()) or private.is_super_admin());
grant select on public.coach_reviews to authenticated;

-- ---------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------
-- Darf diese Betreuung (Anfrage) jetzt bewertet werden?
create or replace function private.review_eligible(p_req public.coach_requests)
returns boolean language sql stable set search_path = '' as $$
  select p_req.linked_at is not null and (
    (p_req.status = 'linked' and p_req.linked_at <= now() - interval '14 days')
    or (p_req.status = 'ended' and coalesce(p_req.ended_at, now()) >= now() - interval '12 months'));
$$;

-- Öffentliche Darstellung einer Bewertung (ohne Nutzer-ID, ohne Moderationsdaten)
create or replace function private.review_json(r public.coach_reviews)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'rating', r.rating, 'body', r.body,
    'displayName', case when r.show_name then r.display_name end,
    'publishedAt', r.published_at, 'coachingFrom', r.coaching_from, 'coachingUntil', r.coaching_until,
    'reply', r.reply, 'replyAt', r.reply_at);
$$;

create or replace function private.review_summary(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ratingAvg', round(avg(rating)::numeric, 1), 'ratingCount', count(*))
  from public.coach_reviews where organization_id = p_org and status = 'approved';
$$;
revoke all on function private.review_eligible(public.coach_requests), private.review_json(public.coach_reviews), private.review_summary(uuid) from public, anon;
grant execute on function private.review_eligible(public.coach_requests), private.review_json(public.coach_reviews), private.review_summary(uuid) to authenticated;

-- Steckbrief-Darstellung um Durchschnitt und Anzahl erweitern (Liste, Profil, Prüfung)
create or replace function private.listing_json(p_org uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('organizationId', o.id, 'name', o.name, 'city', o.city,
    'headline', l.headline, 'bio', l.bio, 'focusAreas', to_jsonb(l.focus_areas), 'languages', to_jsonb(l.languages),
    'formats', to_jsonb(l.formats), 'locationText', l.location_text, 'openSlots', l.open_slots,
    'photoPath', l.photo_path, 'videoPath', l.video_path) || private.review_summary(o.id)
  from public.coach_listings l join public.organizations o on o.id = l.organization_id
  where l.organization_id = p_org;
$$;
revoke all on function private.listing_json(uuid) from public, anon;

create or replace function private.notify_org_managers(p_org uuid, p_type text, p_link text, p_key text)
returns void language sql security definer set search_path = '' as $$
  select private.notify(m.user_id, p_org, 'system', 'coach.' || p_type, '{}'::jsonb, p_link, p_key || ':' || m.user_id)
  from public.organization_members m
  where m.organization_id = p_org and m.status = 'active' and m.role not in ('client', 'prospect')
    and (m.role = 'owner' or exists (select 1 from public.role_permissions rp where rp.role = m.role and rp.permission_key = 'organization.manage'));
$$;
revoke all on function private.notify_org_managers(uuid, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Nutzer: bewerten, ändern, löschen
-- ---------------------------------------------------------------------
create or replace function public.submit_coach_review(p_request uuid, p_rating int, p_body text, p_show_name boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_req public.coach_requests; v_old public.coach_reviews; v_id uuid := gen_random_uuid();
  v_body text := nullif(btrim(coalesce(p_body, '')), ''); v_name text; v_full text;
begin
  select * into v_req from public.coach_requests where id = p_request for update;
  if v_req.id is null or v_req.requester_id <> v_me then raise exception 'forbidden' using errcode = '42501'; end if;
  if not private.review_eligible(v_req) then raise exception 'not_eligible' using errcode = '22023'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'invalid_rating' using errcode = '22023'; end if;
  if char_length(coalesce(v_body, '')) > 1500 or coalesce(v_body, '') ~ '[<>]' then raise exception 'invalid_body' using errcode = '22023'; end if;
  select coalesce(btrim(full_name), '') into v_full from public.profiles where id = v_me;
  v_name := nullif(btrim(split_part(v_full, ' ', 1) || coalesce(' ' || nullif(left(btrim(substr(v_full, char_length(split_part(v_full, ' ', 1)) + 1)), 1), '') || '.', '')), '');
  v_name := left(v_name, 60);

  select * into v_old from public.coach_reviews where request_id = p_request for update;
  if v_old.id is not null then
    if v_old.status = 'removed' then raise exception 'review_removed' using errcode = '22023'; end if;
    update public.coach_reviews set rating = p_rating, body = v_body, show_name = coalesce(p_show_name, true), display_name = v_name,
      status = 'pending', moderation_note = null, moderated_at = null, moderated_by = null,
      coaching_until = case when v_req.status = 'ended' then v_req.ended_at::date end
    where id = v_old.id;
    return v_old.id;
  end if;
  insert into public.coach_reviews (id, organization_id, request_id, author_id, rating, body, show_name, display_name, coaching_from, coaching_until)
  values (v_id, v_req.organization_id, p_request, v_me, p_rating, v_body, coalesce(p_show_name, true), v_name,
          v_req.linked_at::date, case when v_req.status = 'ended' then v_req.ended_at::date end);
  return v_id;
end $$;

create or replace function public.delete_my_coach_review(p_review uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  delete from public.coach_reviews where id = p_review and author_id = (select auth.uid()) returning organization_id into v_org;
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

-- Eigene Bewertung zur Anfrage (inkl. Prüfstatus und Begründung)
create or replace function public.my_coach_review(p_request uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('eligible', private.review_eligible(r),
    'review', (select private.review_json(v) || jsonb_build_object('status', v.status, 'showName', v.show_name, 'note', v.moderation_note,
                 'updatedAt', v.updated_at, 'storedName', v.display_name)
               from public.coach_reviews v where v.request_id = r.id))
  from public.coach_requests r where r.id = p_request and r.requester_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Anzeige im Steckbrief („Coach finden“)
-- ---------------------------------------------------------------------
create or replace function public.coach_finder_reviews(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_view_listing(p_org) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(private.review_json(r) order by r.published_at desc)
    from public.coach_reviews r where r.organization_id = p_org and r.status = 'approved'), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Coach: eigene Bewertungen sehen, antworten, melden
-- ---------------------------------------------------------------------
create or replace function public.org_coach_reviews(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('summary', private.review_summary(p_org),
    'reviews', coalesce((select jsonb_agg(private.review_json(r) || jsonb_build_object('reportedAt', r.reported_at, 'reportReason', r.report_reason)
                          order by r.published_at desc)
                         from public.coach_reviews r where r.organization_id = p_org and r.status = 'approved'), '[]'::jsonb),
    'pending', (select count(*) from public.coach_reviews r where r.organization_id = p_org and r.status = 'pending'));
end $$;

create or replace function public.reply_coach_review(p_review uuid, p_reply text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_rev public.coach_reviews; v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  select * into v_rev from public.coach_reviews where id = p_review for update;
  if v_rev.id is null or not private.has_permission(v_rev.organization_id, 'organization.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_rev.status <> 'approved' then raise exception 'invalid_state' using errcode = '22023'; end if;
  if char_length(coalesce(v_reply, '')) > 1000 or coalesce(v_reply, '') ~ '[<>]' then raise exception 'invalid_body' using errcode = '22023'; end if;
  update public.coach_reviews set reply = v_reply, reply_at = case when v_reply is null then null else now() end,
    reply_by = case when v_reply is null then null else (select auth.uid()) end
  where id = p_review;
  if v_reply is not null then
    perform private.notify(v_rev.author_id, v_rev.organization_id, 'client', 'client.review_replied',
      jsonb_build_object('coach', (select name from public.organizations where id = v_rev.organization_id)),
      '/kunde/coach-finden/anfrage', 'review:' || v_rev.id || ':reply:' || extract(epoch from now())::bigint);
  end if;
end $$;

create or replace function public.report_coach_review(p_review uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_rev public.coach_reviews; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_rev from public.coach_reviews where id = p_review for update;
  if v_rev.id is null or not private.has_permission(v_rev.organization_id, 'organization.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_rev.status <> 'approved' then raise exception 'invalid_state' using errcode = '22023'; end if;
  if v_rev.reported_at is not null then raise exception 'already_reported' using errcode = '22023'; end if;
  if char_length(coalesce(v_reason, '')) not between 10 and 1000 then raise exception 'reason_required' using errcode = '22023'; end if;
  update public.coach_reviews set reported_at = now(), report_reason = v_reason where id = p_review;
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_rev.organization_id, (select auth.uid()), 'review.reported', 'coach_review', v_rev.id, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Super-Admin: Prüfung und Meldungen
-- ---------------------------------------------------------------------
-- p_action: approve | reject (vor Veröffentlichung) | remove (veröffentlicht, nach Meldung) | keep (Meldung zurückweisen) | remove_reply
create or replace function public.admin_moderate_review(p_review uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_rev public.coach_reviews; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), ''); v_coach text;
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_rev from public.coach_reviews where id = p_review for update;
  if v_rev.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_action in ('reject', 'remove') and v_note is null then raise exception 'note_required' using errcode = '22023'; end if;
  select name into v_coach from public.organizations where id = v_rev.organization_id;

  if p_action in ('approve', 'reject') then
    if v_rev.status <> 'pending' then raise exception 'not_pending' using errcode = '22023'; end if;
    update public.coach_reviews set status = case when p_action = 'approve' then 'approved' else 'rejected' end,
      moderation_note = v_note, moderated_at = now(), moderated_by = (select auth.uid()),
      published_at = case when p_action = 'approve' then now() else published_at end,
      reported_at = null, report_reason = null
    where id = p_review;
    perform private.notify(v_rev.author_id, v_rev.organization_id, 'client',
      case when p_action = 'approve' then 'client.review_approved' else 'client.review_rejected' end,
      jsonb_build_object('coach', v_coach), '/kunde/coach-finden/anfrage', 'review:' || v_rev.id || ':' || p_action || ':' || extract(epoch from now())::bigint);
    if p_action = 'approve' then
      perform private.notify_org_managers(v_rev.organization_id, 'review_published', '/app/steckbrief', 'review:' || v_rev.id || ':published:' || extract(epoch from now())::bigint);
    end if;
  elsif p_action = 'remove' then
    if v_rev.status <> 'approved' then raise exception 'invalid_state' using errcode = '22023'; end if;
    update public.coach_reviews set status = 'removed', moderation_note = v_note, moderated_at = now(), moderated_by = (select auth.uid())
    where id = p_review;
    perform private.notify(v_rev.author_id, v_rev.organization_id, 'client', 'client.review_removed', jsonb_build_object('coach', v_coach),
      '/kunde/coach-finden/anfrage', 'review:' || v_rev.id || ':removed');
  elsif p_action = 'keep' then
    if v_rev.reported_at is null then raise exception 'invalid_state' using errcode = '22023'; end if;
    update public.coach_reviews set reported_at = null, report_reason = null, moderated_at = now(), moderated_by = (select auth.uid()) where id = p_review;
    perform private.notify_org_managers(v_rev.organization_id, 'review_report_kept', '/app/steckbrief', 'review:' || v_rev.id || ':kept:' || extract(epoch from now())::bigint);
  elsif p_action = 'remove_reply' then
    if v_rev.reply is null then raise exception 'invalid_state' using errcode = '22023'; end if;
    update public.coach_reviews set reply = null, reply_at = null, reply_by = null where id = p_review;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_rev.organization_id, (select auth.uid()), 'review.' || p_action, 'coach_review', v_rev.id, '{}'::jsonb);
end $$;

create or replace function public.admin_list_reviews()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pending', coalesce((select jsonb_agg(private.review_json(r) || jsonb_build_object('coach', o.name, 'slug', o.slug, 'storedName', r.display_name,
                          'showName', r.show_name, 'updatedAt', r.updated_at) order by r.updated_at)
      from public.coach_reviews r join public.organizations o on o.id = r.organization_id where r.status = 'pending'), '[]'::jsonb),
    'reported', coalesce((select jsonb_agg(private.review_json(r) || jsonb_build_object('coach', o.name, 'slug', o.slug, 'storedName', r.display_name,
                          'showName', r.show_name, 'reportedAt', r.reported_at, 'reportReason', r.report_reason) order by r.reported_at)
      from public.coach_reviews r join public.organizations o on o.id = r.organization_id where r.status = 'approved' and r.reported_at is not null), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x.j order by x.moderated_at desc) from (
      select private.review_json(r) || jsonb_build_object('coach', o.name, 'status', r.status, 'note', r.moderation_note, 'moderatedAt', r.moderated_at) as j, r.moderated_at
      from public.coach_reviews r join public.organizations o on o.id = r.organization_id
      where r.status <> 'pending' and r.moderated_at is not null order by r.moderated_at desc limit 30) x), '[]'::jsonb)
  );
end $$;

revoke all on function public.submit_coach_review(uuid, int, text, boolean), public.delete_my_coach_review(uuid), public.my_coach_review(uuid),
  public.coach_finder_reviews(uuid), public.org_coach_reviews(uuid), public.reply_coach_review(uuid, text), public.report_coach_review(uuid, text),
  public.admin_moderate_review(uuid, text, text), public.admin_list_reviews() from public, anon;
grant execute on function public.submit_coach_review(uuid, int, text, boolean), public.delete_my_coach_review(uuid), public.my_coach_review(uuid),
  public.coach_finder_reviews(uuid), public.org_coach_reviews(uuid), public.reply_coach_review(uuid, text), public.report_coach_review(uuid, text),
  public.admin_moderate_review(uuid, text, text), public.admin_list_reviews() to authenticated;
