-- Einladungen per E-Mail: Ausgang kann an eine Adresse ohne Konto senden (eingeladene Personen haben noch keins).

alter table public.email_outbox
  add column to_email text check (to_email is null or (char_length(to_email) <= 254 and to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  add column locale text check (locale is null or locale in ('de', 'en')),
  add constraint email_outbox_recipient check (to_user_id is not null or to_email is not null);

create or replace function public.claim_email_outbox(p_limit int default 20)
returns table (id uuid, email text, locale text, subject_key text, subject_params jsonb, body text, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    select o.id from public.email_outbox o
    where o.status = 'pending' and o.next_attempt_at <= now()
    order by o.next_attempt_at limit least(greatest(p_limit, 1), 200)
    for update skip locked
  )
  update public.email_outbox o set status = 'sending', attempts = o.attempts + 1
  from c where o.id = c.id
  returning o.id,
    coalesce((select u.email::text from auth.users u where u.id = o.to_user_id), o.to_email),
    coalesce((select p.locale from public.profiles p where p.id = o.to_user_id), o.locale, 'de'),
    o.subject_key, o.subject_params, o.body, o.attempts;
end $$;

-- Nach erfolgreichem Versand den Einladungslink (gültiges Token) nicht im Ausgang aufbewahren
create or replace function public.complete_email(p_id uuid, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.email_outbox set
    status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'pending' end,
    sent_at = case when p_ok then now() end,
    next_attempt_at = now() + make_interval(mins => (power(2, least(attempts, 6)) * 5)::int),
    last_error = case when p_ok then null else left(p_error, 300) end,
    body = case when p_ok and subject_key like 'emails.invitation.%' then '-' else body end
  where id = p_id;
$$;

revoke execute on function public.claim_email_outbox(int) from public, anon, authenticated;
revoke execute on function public.complete_email(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_email_outbox(int) to service_role;
grant execute on function public.complete_email(uuid, boolean, text) to service_role;
