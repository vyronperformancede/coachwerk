-- Konto sofort löschen (Selbstbedienung statt Löschantrag)
-- 1) Fremdschlüssel, die das Löschen eines Benutzers bisher verhindert hätten
alter table public.admin_access_grants drop constraint admin_access_grants_approved_by_fkey,
  add constraint admin_access_grants_approved_by_fkey foreign key (approved_by) references auth.users (id) on delete set null;

alter table public.goal_contracts alter column coach_signed_by drop not null;
alter table public.goal_contracts drop constraint goal_contracts_coach_signed_by_fkey,
  add constraint goal_contracts_coach_signed_by_fkey foreign key (coach_signed_by) references auth.users (id) on delete set null;

-- 2) Löscht ein Kunde sein Konto, bleibt für den Coach eine Löschanfrage zu den Coaching-Daten erhalten
--    (Coach ist Verantwortlicher dieser Daten). Bezug dann über client_id statt user_id.
alter table public.privacy_requests alter column user_id drop not null;
alter table public.privacy_requests drop constraint privacy_requests_user_id_fkey,
  add constraint privacy_requests_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;
alter table public.privacy_requests add column client_id uuid references public.clients (id) on delete cascade;
alter table public.privacy_requests add column account_deleted_at timestamptz;
create index privacy_requests_client_idx on public.privacy_requests (client_id) where client_id is not null;

-- 3) Löschen eines Kontos: eigene RPC nur für den Service-Client. Sie markiert die Transaktion, damit Schutz-Trigger
--    das Nullsetzen von Verweisen (ON DELETE SET NULL) zulassen, und löscht dann den Benutzer.
create or replace function public.delete_user_account(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.account_deletion', 'on', true);
  -- Buchungs-Gastgeber im Lead-Formular: Typ und Gastgeber nur gemeinsam (Check), also beides lösen
  update public.lead_forms set booking_type_id = null, booking_host_id = null where booking_host_id = p_user;
  delete from auth.users where id = p_user;
end $$;
revoke all on function public.delete_user_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_account(uuid) to service_role;

-- 4) Schutz-Trigger auf Tabellen mit solchen Verweisen: bei UPDATE während einer Konto-Löschung durchlassen.
--    Die Funktionen werden aus ihrer aktuellen Definition umgeschrieben (erste Zeile nach "begin").
do $do$
declare r record; def text; patched text;
begin
  for r in
    select distinct p.oid as fn
    from pg_constraint c
    join pg_trigger t on t.tgrelid = c.conrelid and not t.tgisinternal and (t.tgtype & 16) <> 0
    join pg_proc p on p.oid = t.tgfoid
    join pg_namespace n on n.oid = p.pronamespace
    where c.contype = 'f' and c.confdeltype = 'n'
      and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass, 'public.clients'::regclass)
      and n.nspname = 'private' and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
      and p.proname not in ('protect_columns', 'touch_updated_at')
      and p.prosrc ~* 'raise\s+exception'
      and p.prosrc !~ 'app\.account_deletion'
  loop
    def := pg_get_functiondef(r.fn);
    patched := regexp_replace(def, '(\n\s*begin\s*\n)',
      E'\\1  if tg_op = ''UPDATE'' and current_setting(''app.account_deletion'', true) = ''on'' then return new; end if;\n', 'i');
    if patched = def then raise exception 'could not patch %', r.fn::regproc; end if;
    execute patched;
  end loop;
end $do$;
