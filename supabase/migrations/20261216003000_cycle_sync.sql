-- Zyklusbasiertes Training und Ernährung (baut auf dem freiwilligen Zyklus-Tracker §32 auf)
-- - Einstellungen je Kundin: Zyklusart, durchschnittliche Länge, Periodendauer, letzter Periodenstart,
--   getrennte Schalter für Trainings- und Kalorienanpassung, Kalorienzuschlag in der Lutealphase.
-- - Anpassungen nur nach eigener, ausdrücklicher Einwilligung (sync_consent_at), jederzeit abschaltbar.
-- - Coaches lesen die Einstellungen nur mit Freigabe der Kundin (wie die Einträge).
-- - Weiterhin global hinter feature_flags 'module.cycle_tracking' (AUS bis zur Rechtsprüfung).
-- - Entscheidung der Person 2026-12-16: Funktion 'cycle_tracking' in allen Tarifen (Coach + Selbst-Tracker).

alter table public.cycle_settings
  add column cycle_type text not null default 'natural' check (cycle_type in ('natural', 'hormonal', 'irregular')),
  add column avg_cycle_length smallint not null default 28 check (avg_cycle_length between 21 and 45),
  add column period_length smallint not null default 5 check (period_length between 2 and 10),
  add column last_period_start date check (last_period_start between date '2000-01-01' and current_date + 1),
  add column adapt_training boolean not null default false,
  add column adapt_nutrition boolean not null default false,
  add column luteal_kcal smallint not null default 150 check (luteal_kcal between 0 and 300),
  add column sync_consent_at timestamptz,
  add column updated_at timestamptz not null default now(),
  -- Anpassungen nur mit Einwilligung
  add constraint cycle_settings_sync_consent check ((not adapt_training and not adapt_nutrition) or sync_consent_at is not null);

create trigger cycle_settings_touch before update on public.cycle_settings for each row execute function private.touch_updated_at();
create trigger cycle_settings_protect before update on public.cycle_settings for each row execute function private.protect_columns('client_id', 'organization_id', 'enabled_at');

-- Freigegebene Teammitglieder dürfen die Einstellungen lesen (für die Phasenanzeige), nie ändern
create policy cycle_settings_shared_select on public.cycle_settings for select to authenticated using (private.has_health_share(client_id, 'cycle'));

-- Alle Tarife enthalten die Funktion (globaler Schalter bleibt maßgeblich)
update public.subscription_plans set features = array_append(features, 'cycle_tracking')
where not ('cycle_tracking' = any(features));

-- Öffentliche Seiten (Preise, Funktionen, Startseite, Hilfe) werben erst damit, wenn der Schalter an ist
create or replace function public.cycle_module_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from public.feature_flags where key = 'module.cycle_tracking'), false);
$$;
revoke all on function public.cycle_module_enabled() from public;
grant execute on function public.cycle_module_enabled() to anon, authenticated;
