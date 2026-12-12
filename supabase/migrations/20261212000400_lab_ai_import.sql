-- Laborbefund per KI auslesen (Erweiterung des Laborwerte-Moduls, Paket 8a). Standardmäßig AUS.
-- Der Kunde lädt einen Befund (PDF/Foto) hoch; die KI liest NUR Messwert, Wert, Einheit und Referenzbereich aus
-- (keine Bewertung, Diagnose oder Empfehlung). Der Kunde prüft und korrigiert alles, bevor etwas gespeichert wird.
-- Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.lab_ai' (Super-Admin) – zusätzlich zu 'module.lab_values'
--   3. Funktion 'lab_ai' im Tarif bzw. als individuelle Freischaltung UND Funktion 'lab_values' aktiv
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Coach-Organisationen: Aktivierung durch Inhaber/Admin (organization_ai_settings.lab_import_enabled)
--      Persönliche Bereiche (Selbst-Tracker): entfällt
--   6. Ausdrückliche, widerrufbare Einwilligung des Kunden (consent kind 'ai_lab_import', Art. 9 Abs. 2 lit. a DSGVO)
-- Weder Befundinhalt noch KI-Ergebnis werden ungeprüft gespeichert; gezählt wird nur Funktion + Zeitpunkt (Kontingent).

insert into public.feature_flags (key, description, enabled) values
  ('module.lab_ai', 'Laborbefund per KI auslesen (erst nach Kostenfreigabe, Datenschutz- und MDR-Prüfung aktivieren)', false)
on conflict (key) do nothing;

create or replace function private.org_entitlements(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e jsonb; v_trial boolean;
begin
  e := private.org_entitlements_plan(p_org)
    || jsonb_build_object('personal', exists (select 1 from public.organizations where id = p_org and kind = 'personal'));
  v_trial := coalesce(e ->> 'status', '') = 'trialing';
  if (e -> 'features') ? 'ai_assistant' and (
       v_trial or not exists (select 1 from public.feature_flags ff where ff.key = 'module.ai_assistant' and ff.enabled)) then
    e := jsonb_set(e, '{features}', coalesce((select jsonb_agg(f) from jsonb_array_elements(e -> 'features') f where f <> to_jsonb('ai_assistant'::text)), '[]'::jsonb));
  end if;
  -- KI-Auslesen nur zusammen mit dem (bereits gefilterten) Laborwerte-Modul, globalem Schalter und außerhalb des Testzeitraums
  if (e -> 'features') ? 'lab_ai' and (
       v_trial or not ((e -> 'features') ? 'lab_values')
       or not exists (select 1 from public.feature_flags ff where ff.key = 'module.lab_ai' and ff.enabled)) then
    e := jsonb_set(e, '{features}', coalesce((select jsonb_agg(f) from jsonb_array_elements(e -> 'features') f where f <> to_jsonb('lab_ai'::text)), '[]'::jsonb));
  end if;
  return e;
end $$;

-- Aktivierung je Organisation (eigener Schalter, unabhängig vom Check-in-Assistenten)
alter table public.organization_ai_settings add column lab_import_enabled boolean not null default false;

-- Einwilligungsart + Text (Plattform, Version 1)
alter table public.consent_documents drop constraint if exists consent_documents_kind_check;
alter table public.consent_documents add constraint consent_documents_kind_check
  check (kind in ('terms', 'consumer_terms', 'privacy', 'health_data', 'progress_photos', 'marketing_photos', 'ai_processing', 'ai_lab_import', 'vialwerk_link', 'custom'));

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_lab_import', 1, 'Laborbefund per KI auslesen',
   'Ich willige ein, dass Laborbefunde, die ich selbst zum Auslesen hochlade, an den KI-Dienst Anthropic (Claude) übertragen werden, '
   || 'damit Messwerte, Werte, Einheiten und Referenzbereiche als Vorschlag zum Eintragen erkannt werden. '
   || 'Bei PDF-Dateien mit Text werden vorher mein Name, E-Mail-Adresse, Telefonnummer und Geburtsdatum durch Platzhalter ersetzt; '
   || 'Fotos und gescannte PDF-Dateien werden als Bild übertragen und können alle darauf sichtbaren Angaben enthalten. '
   || 'Die KI bewertet die Werte nicht und gibt keine Diagnose oder Empfehlung. Ich prüfe die Vorschläge selbst; gespeichert wird erst nach meiner Bestätigung. '
   || 'Die Verarbeitung kann in den USA stattfinden (EU-Standardvertragsklauseln). Der Anbieter verwendet die Daten nicht zum Training. '
   || 'Die Einwilligung ist freiwillig und jederzeit in den Einstellungen widerrufbar; Werte kann ich jederzeit auch von Hand eintragen.',
   false, now())
on conflict do nothing;

-- Hat der angemeldete Nutzer selbst in das KI-Auslesen eingewilligt? (nur eigener Status)
create or replace function public.my_lab_ai_consent()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consent_records r
    join public.consent_documents d on d.id = r.consent_document_id
    where r.user_id = (select auth.uid()) and d.kind = 'ai_lab_import' and d.organization_id is null
      and r.granted and r.withdrawn_at is null
  );
$$;
revoke execute on function public.my_lab_ai_consent() from public, anon;
grant execute on function public.my_lab_ai_consent() to authenticated;
