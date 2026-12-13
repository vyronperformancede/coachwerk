-- Kündigen mit Rückhol-Angebot (A-I-1-Abo von Coaching-Organisationen und Selbst-Trackern).
--  * Kündigen bleibt immer mit einem Klick möglich (§ 312k BGB); Grund und Angebote sind freiwillig.
--  * Pause: Stripe-Abo pausieren (Restzeit als Guthaben), automatische Fortsetzung nach 1–3 Monaten.
--  * Rückhol-Rabatt: höchstens einmal je Organisation.
--  * Gründe werden ohne Freitext-Pflicht gespeichert und sind nur für den Super-Admin lesbar.

alter table public.subscriptions
  add column pause_until timestamptz,
  add column retention_offer_used_at timestamptz;

create table public.subscription_cancellations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  audience text not null check (audience in ('coach', 'personal')),
  reason text check (reason in ('too_expensive', 'not_using', 'missing_feature', 'switching', 'technical', 'temporary', 'other')),
  comment text check (char_length(comment) <= 500 and comment !~ '[<>]'),
  outcome text not null check (outcome in ('cancelled', 'paused', 'discount', 'resumed')),
  created_at timestamptz not null default now()
);
create index subscription_cancellations_created_idx on public.subscription_cancellations (created_at desc);
create index subscription_cancellations_org_idx on public.subscription_cancellations (organization_id);
alter table public.subscription_cancellations enable row level security;
-- Lesen nur Super-Admin; geschrieben wird ausschließlich serverseitig (Service-Role) nach Prüfung der Berechtigung.
create policy subscription_cancellations_admin_read on public.subscription_cancellations for select to authenticated
  using (private.is_super_admin());
grant select on public.subscription_cancellations to authenticated;

-- Auswertung für den Super-Admin: Gründe und Ergebnisse der letzten N Tage
create or replace function public.cancellation_stats(p_days int default 90)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'byReason', (select coalesce(jsonb_object_agg(coalesce(reason, 'none'), n), '{}'::jsonb) from (
      select reason, count(*) n from public.subscription_cancellations
      where created_at > now() - make_interval(days => greatest(1, least(p_days, 730))) group by reason) q),
    'byOutcome', (select coalesce(jsonb_object_agg(outcome, n), '{}'::jsonb) from (
      select outcome, count(*) n from public.subscription_cancellations
      where created_at > now() - make_interval(days => greatest(1, least(p_days, 730))) group by outcome) q),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('reason', reason, 'comment', comment, 'at', created_at) order by created_at desc), '[]'::jsonb) from (
      select reason, comment, created_at from public.subscription_cancellations
      where comment is not null and created_at > now() - make_interval(days => greatest(1, least(p_days, 730)))
      order by created_at desc limit 50) c)
  );
end $$;
revoke all on function public.cancellation_stats(int) from public, anon;
grant execute on function public.cancellation_stats(int) to authenticated;
