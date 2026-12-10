-- Sicherheitsprüfung (Abschluss Erweiterung): PostgreSQL vergibt EXECUTE auf neue Funktionen standardmäßig an PUBLIC.
-- Die schemabezogene Default-Privilege-Rücknahme aus 20261210002300 hebt diese globale Voreinstellung nicht auf,
-- daher waren 21 neuere Funktionen für nicht angemeldete Aufrufer (anon) ausführbar. Alle prüfen zwar selbst die
-- Anmeldung bzw. Berechtigung, die Freigabe wird hier aber grundsätzlich korrigiert.

-- 1) Globale Voreinstellung: künftig kein EXECUTE mehr für PUBLIC
alter default privileges for role postgres revoke execute on functions from public;

-- 2) Bestehende Funktionen im Schema public: PUBLIC entziehen, angemeldete Nutzer und Systemprozesse behalten Zugriff.
--    Bewusst öffentliche Funktionen haben eine eigene, ausdrückliche anon-Freigabe und bleiben damit erreichbar.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)
  loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
