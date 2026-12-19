-- Wochenkonto: Untergrenze je Tag („Kein Tag unter …“), in Prozent des Tagesziels oder in kcal.
-- Kunde stellt sie selbst ein; legt der Coach sie fest (RPC), ist sie für den Kunden gesperrt, bis der Coach freigibt.
alter table public.client_nutrition_settings
  add column bank_min_unit text not null default 'pct' check (bank_min_unit in ('pct', 'kcal')),
  -- NULL = Standard (60 %)
  add column bank_min_value smallint check (bank_min_value is null or (bank_min_unit = 'pct' and bank_min_value between 30 and 95)
    or (bank_min_unit = 'kcal' and bank_min_value between 500 and 5000)),
  -- Vom Team festgelegt (Kunde kann nicht ändern); nur über RPC
  add column bank_min_by_staff boolean not null default false;
comment on column public.client_nutrition_settings.bank_min_value is 'Wochenkonto: kein Tag unter diesem Wert (bank_min_unit pct = % des Tagesziels, kcal); NULL = 60 %';

create or replace function private.week_bank_min_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 or coalesce((select auth.role()), '') = 'service_role'
     or current_setting('coachwerk.staff_bank_min', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.bank_min_by_staff := false;
    return new;
  end if;
  if old.bank_min_by_staff and (new.bank_min_unit, new.bank_min_value) is distinct from (old.bank_min_unit, old.bank_min_value) then
    raise exception 'bank_min_locked' using errcode = '42501';
  end if;
  new.bank_min_by_staff := old.bank_min_by_staff;
  return new;
end $$;
create trigger client_nutrition_settings_bank_min_guard before insert or update on public.client_nutrition_settings
  for each row execute function private.week_bank_min_guard();

/** Team legt die Wochenkonto-Untergrenze eines Kunden fest (p_lock = true) oder gibt sie frei (p_lock = false). */
create or replace function public.set_client_bank_min(p_client uuid, p_unit text, p_value smallint, p_lock boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if not private.can_staff_client_perm(p_client, 'nutrition.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select organization_id into v_org from public.clients where id = p_client;
  perform set_config('coachwerk.staff_bank_min', 'on', true);
  insert into public.client_nutrition_settings as s (client_id, organization_id, bank_min_unit, bank_min_value, bank_min_by_staff, updated_at)
  values (p_client, v_org, coalesce(p_unit, 'pct'), p_value, coalesce(p_lock, false), now())
  on conflict (client_id) do update set
    bank_min_unit = excluded.bank_min_unit, bank_min_value = excluded.bank_min_value,
    bank_min_by_staff = excluded.bank_min_by_staff, updated_at = now();
  perform set_config('coachwerk.staff_bank_min', 'off', true);
end $$;
revoke execute on function public.set_client_bank_min(uuid, text, smallint, boolean) from public, anon;
grant execute on function public.set_client_bank_min(uuid, text, smallint, boolean) to authenticated;
