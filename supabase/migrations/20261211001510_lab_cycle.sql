-- Erweiterung Paket 8: Laborwerte-Dokumentation (§31) und freiwilliger Zyklus-Tracker (§32)
-- Beide Module sind standardmäßig AUS: Sie brauchen (1) den globalen Schalter module.lab_values bzw. module.cycle_tracking
-- (Super-Admin, erst nach Datenschutz- und medizinprodukterechtlicher Prüfung) und (2) die Funktion im Tarif bzw. als
-- individuelle Freischaltung der Organisation. Daten gehören dem Kunden; Coaches sehen sie nur nach ausdrücklicher,
-- jederzeit widerrufbarer Freigabe je Person. Keine Auswertung, Diagnose oder Empfehlung.

insert into public.feature_flags (key, description, enabled) values
  ('module.lab_values', 'Laborwerte-Dokumentation (erst nach Datenschutz- und MDR-Prüfung aktivieren)', false),
  ('module.cycle_tracking', 'Freiwilliger Zyklus-Tracker (erst nach Datenschutzprüfung aktivieren)', false)
on conflict (key) do nothing;

create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.subscriptions; p public.subscription_plans; o public.organization_entitlement_overrides; v_active boolean; v_grace int;
begin
  select * into s from public.subscriptions where organization_id = p_org;
  if s.id is null then
    return jsonb_build_object('active', false, 'status', 'none', 'features', '[]'::jsonb, 'maxActiveClients', 0, 'maxStaff', 1, 'storageMb', 0);
  end if;
  select * into p from public.subscription_plans where id = s.plan_id;
  select * into o from public.organization_entitlement_overrides where organization_id = p_org;
  select coalesce((value #>> '{}')::int, 7) into v_grace from public.system_settings where key = 'billing.grace_days';
  v_active := case
    when s.status = 'trialing' then s.trial_end is null or s.trial_end > now()
    when s.status = 'active' then true
    -- Kulanzzeit bei fehlgeschlagener Zahlung
    when s.status = 'past_due' then coalesce(s.current_period_end, now()) + make_interval(days => coalesce(v_grace, 7)) > now()
    else false
  end;
  return jsonb_build_object(
    'active', v_active,
    'status', case when s.status = 'trialing' and not v_active then 'expired' else s.status::text end,
    'plan', p.key, 'planName', p.name, 'trialEnd', s.trial_end, 'currentPeriodEnd', s.current_period_end,
    'cancelAtPeriodEnd', s.cancel_at_period_end, 'interval', s.interval, 'hasStripe', s.stripe_subscription_id is not null,
    'features', case when v_active then to_jsonb(array(
      select distinct f from unnest(p.features || coalesce(o.extra_features, '{}')) f
      -- Sensible Module zusätzlich hinter globalem Schalter (Super-Admin, nach rechtlicher Prüfung)
      where f not in ('lab_values', 'cycle_tracking')
         or exists (select 1 from public.feature_flags ff where ff.key = 'module.' || f and ff.enabled))) else '[]'::jsonb end,
    'maxActiveClients', case when v_active then coalesce(o.max_active_clients, p.max_active_clients) else 0 end,
    'unlimitedClients', v_active and coalesce(o.max_active_clients, p.max_active_clients) is null,
    'maxStaff', case when v_active then coalesce(o.max_staff, p.max_staff) else 1 end,
    'unlimitedStaff', v_active and coalesce(o.max_staff, p.max_staff) is null,
    'storageMb', case when v_active then coalesce(o.storage_mb, p.storage_mb) else 0 end,
    'unlimitedStorage', v_active and coalesce(o.storage_mb, p.storage_mb) is null
  );
end $$;

create or replace function private.health_module_on(p_org uuid, p_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.org_has_feature(p_org, case p_module when 'lab' then 'lab_values' when 'cycle' then 'cycle_tracking' end);
$$;

-- Freigaben des Kunden an einzelne Teammitglieder (nie automatisch)
create table public.health_shares (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  member_id uuid not null references public.organization_members (id) on delete cascade,
  module text not null check (module in ('lab', 'cycle')),
  created_at timestamptz not null default now(),
  unique (client_id, member_id, module)
);

create or replace function private.health_share_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.clients where id = new.client_id) is distinct from new.organization_id
     or not exists (select 1 from public.organization_members m where m.id = new.member_id and m.organization_id = new.organization_id
                    and m.status = 'active' and m.role not in ('client', 'prospect')) then
    raise exception 'share_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger health_shares_guard before insert or update on public.health_shares for each row execute function private.health_share_guard();

-- Darf der angemeldete Mitarbeiter Gesundheitsdaten dieses Kunden in diesem Modul sehen?
create or replace function private.has_health_share(p_client uuid, p_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.health_shares s
    join public.organization_members m on m.id = s.member_id and m.user_id = (select auth.uid()) and m.status = 'active'
    join public.organizations o on o.id = s.organization_id and o.status = 'active'
    where s.client_id = p_client and s.module = p_module
  ) and private.health_module_on((select organization_id from public.clients where id = p_client), p_module);
$$;

create or replace function private.own_health(p_client uuid, p_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_own_client(p_client) and private.health_module_on((select organization_id from public.clients where id = p_client), p_module);
$$;

alter table public.health_shares enable row level security;
create policy health_shares_select on public.health_shares for select to authenticated using (
  private.is_own_client(client_id) or exists (select 1 from public.organization_members m where m.id = member_id and m.user_id = (select auth.uid()))
);
create policy health_shares_insert on public.health_shares for insert to authenticated with check (private.own_health(client_id, module));
create policy health_shares_delete on public.health_shares for delete to authenticated using (private.is_own_client(client_id));

-- ---------------------------------------------------------------------
-- §31 Laborwerte
-- ---------------------------------------------------------------------
create table public.lab_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  measured_on date not null check (measured_on between date '1900-01-01' and current_date + 1),
  marker text not null check (char_length(marker) between 1 and 80),
  value numeric check (value between -1e9 and 1e9),
  value_text text check (char_length(value_text) <= 80),
  unit text check (char_length(unit) <= 20),
  ref_low numeric, ref_high numeric,
  ref_text text check (char_length(ref_text) <= 80),
  source text not null default 'manual' check (source in ('manual', 'lab_report', 'import')),
  lab_name text check (char_length(lab_name) <= 120),
  notes text check (char_length(notes) <= 1000),
  file_id uuid references public.files (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (value is not null or value_text is not null),
  check (ref_low is null or ref_high is null or ref_low <= ref_high)
);
create index lab_results_client_idx on public.lab_results (client_id, marker, measured_on desc);
create trigger lab_results_touch before update on public.lab_results for each row execute function private.touch_updated_at();
create trigger lab_results_protect before update on public.lab_results for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

create or replace function private.lab_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.clients where id = new.client_id) is distinct from new.organization_id then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  if new.file_id is not null and not exists (select 1 from public.files f where f.id = new.file_id and f.client_id = new.client_id and f.purpose::text = 'lab_report') then
    raise exception 'file_mismatch' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger lab_results_guard before insert or update on public.lab_results for each row execute function private.lab_guard();

alter table public.lab_results enable row level security;
create policy lab_results_select on public.lab_results for select to authenticated using (private.own_health(client_id, 'lab') or private.has_health_share(client_id, 'lab'));
create policy lab_results_write on public.lab_results for all to authenticated using (private.own_health(client_id, 'lab')) with check (private.own_health(client_id, 'lab'));

-- Laborbefund-Dateien: auch das Team des Kunden sieht sie nur mit Freigabe
drop policy files_select on public.files;
create policy files_select on public.files for select to authenticated using (
  case when library_item_id is not null then private.can_read_library_file(library_item_id, id)
  else private.can_see_file_scope(client_id, conversation_id)
    and (purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(id, client_id, uploaded_by))
    and (purpose::text <> 'lab_report' or private.own_health(client_id, 'lab') or private.has_health_share(client_id, 'lab')) end
);
drop policy client_files_read on storage.objects;
create policy client_files_read on storage.objects for select to authenticated using (
  bucket_id = 'client-files'
  and exists (
    select 1 from public.files f
    where f.bucket = 'client-files' and f.path = storage.objects.name
      and case when f.library_item_id is not null then private.can_read_library_file(f.library_item_id, f.id)
      else private.can_see_file_scope(f.client_id, f.conversation_id)
        and (f.purpose::text not in ('video_analysis', 'screen_recording') or private.can_read_media(f.id, f.client_id, f.uploaded_by))
        and (f.purpose::text <> 'lab_report' or private.own_health(f.client_id, 'lab') or private.has_health_share(f.client_id, 'lab')) end
  )
);

-- ---------------------------------------------------------------------
-- §32 Zyklus-Tracker (freiwillig, vom Kunden aktiviert, jederzeit vollständig löschbar)
-- ---------------------------------------------------------------------
create table public.cycle_settings (
  client_id uuid primary key references public.clients (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  enabled_at timestamptz not null default now()
);

create table public.cycle_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  entry_date date not null check (entry_date between date '2000-01-01' and current_date + 1),
  flow text check (flow in ('none', 'spotting', 'light', 'medium', 'heavy')),
  symptoms text[] not null default '{}' check (cardinality(symptoms) <= 15 and array_to_string(symptoms, '') !~ '[<>]'),
  wellbeing smallint check (wellbeing between 1 and 5),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, entry_date)
);
create trigger cycle_entries_touch before update on public.cycle_entries for each row execute function private.touch_updated_at();
create trigger cycle_entries_protect before update on public.cycle_entries for each row execute function private.protect_columns('id', 'organization_id', 'client_id', 'created_at');

create or replace function private.cycle_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select organization_id from public.clients where id = new.client_id) is distinct from new.organization_id then
    raise exception 'client_org_mismatch' using errcode = '23514';
  end if;
  if tg_table_name = 'cycle_entries' and not exists (select 1 from public.cycle_settings s where s.client_id = new.client_id) then
    raise exception 'cycle_not_enabled' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger cycle_settings_guard before insert or update on public.cycle_settings for each row execute function private.cycle_guard();
create trigger cycle_entries_guard before insert or update on public.cycle_entries for each row execute function private.cycle_guard();

alter table public.cycle_settings enable row level security;
alter table public.cycle_entries enable row level security;
create policy cycle_settings_own on public.cycle_settings for all to authenticated
  using (private.is_own_client(client_id)) with check (private.own_health(client_id, 'cycle'));
create policy cycle_entries_select on public.cycle_entries for select to authenticated using (private.own_health(client_id, 'cycle') or private.has_health_share(client_id, 'cycle'));
create policy cycle_entries_write on public.cycle_entries for all to authenticated using (private.own_health(client_id, 'cycle')) with check (private.own_health(client_id, 'cycle'));

-- Vollständige Löschung aller Zyklusdaten inkl. Freigaben und Aktivierung
create or replace function public.delete_cycle_data()
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int; v_clients uuid[];
begin
  select array_agg(c.id) into v_clients from public.clients c where c.user_id = auth.uid();
  if v_clients is null then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.cycle_entries where client_id = any(v_clients);
  get diagnostics v_n = row_count;
  delete from public.health_shares where client_id = any(v_clients) and module = 'cycle';
  delete from public.cycle_settings where client_id = any(v_clients);
  return v_n;
end $$;

grant execute on function public.delete_cycle_data() to authenticated;
grant select, insert, delete on public.health_shares to authenticated;
grant select, insert, update, delete on public.lab_results, public.cycle_settings, public.cycle_entries to authenticated;
grant all on public.health_shares, public.lab_results, public.cycle_settings, public.cycle_entries to service_role;

-- Mögliche Empfänger einer Freigabe: die dem Kunden zugewiesenen Teammitglieder (nur für den Kunden selbst)
create or replace function public.health_share_candidates(p_client uuid)
returns table (member_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select distinct m.id, coalesce(nullif(p.display_name, ''), nullif(p.full_name, ''), 'Coach')
  from public.coach_client_assignments a
  join public.organization_members m on m.id = a.member_id and m.status = 'active'
  left join public.profiles p on p.id = m.user_id
  where a.client_id = p_client and private.is_own_client(p_client);
$$;
grant execute on function public.health_share_candidates(uuid) to authenticated;
