# Laborbefund per KI auslesen (Laborwerte-Modul)

Stand: 12.12.2026 · Status: **gebaut, standardmäßig AUS** (kein API-Schlüssel, Schalter aus, in keinem Tarif enthalten).

## Was es kann

Auf `/kunde/laborwerte` lädt der Kunde seinen Laborbefund als PDF oder Foto hoch. Die KI liest **nur** aus:
Messwert, Wert, Einheit, Referenzbereich, Datum der Blutabnahme und Laborname. Keine Bewertung, Diagnose, Erklärung
oder Empfehlung (auch kein „erhöht/auffällig“).

Danach sieht der Kunde eine bearbeitbare Liste (vorausgefüllt), vergleicht mit dem Befund, korrigiert, entfernt
Häkchen bei Werten, die er nicht will, und klickt „Geprüft – Werte speichern“. **Erst dann** wird gespeichert
(`lab_results`, Quelle „Befund“, verknüpft mit der Datei). „Verwerfen“ löscht den hochgeladenen Befund wieder.
Coaches sehen die Werte wie bisher nur nach Freigabe durch den Kunden.

## Datenfluss und Datenminimierung

- Upload über `/api/files/direct` (Scope `lab_report`, nur der Kunde selbst, bis 15 MB, Typprüfung per Magic Bytes) –
  umgeht das 4,5-MB-Limit von Vercel. Fotos werden im Browser auf max. 2400 px verkleinert und neu kodiert (entfernt EXIF/Standort).
- **PDF mit Textebene:** nur der Text wird übertragen; vorher werden Name (Kundenakte + Profil), E-Mail, Telefon,
  Geburtsdatum (`geb.`, `Geburtsdatum` …), URLs und IDs ersetzt (`src/lib/ai/guard.ts`, `maskBirthDates`).
- **Scan-PDF oder Foto:** wird als Dokument bzw. Bild übertragen und kann alle darauf sichtbaren Angaben enthalten
  (im Einwilligungstext und in der Oberfläche offen gesagt; Tipp: nur die Tabelle fotografieren).
- KI-Ergebnis wird nicht gespeichert; Platzhalter, Zukunftsdaten, Dubletten und leere Zeilen werden verworfen (`normalizeLabOutput`).
- `ai_usage_events` zählt nur Funktion (`lab_import`) und Zeitpunkt. Nichts wird geloggt.

Anbieter: Anthropic Claude API, Modell `claude-sonnet-5-5` (änderbar per `AI_LAB_MODEL`), strukturierte Ausgabe
(JSON-Schema), Aufwand „medium“, serverseitiger Fallback bei Ablehnung. Gleicher `ANTHROPIC_API_KEY` wie der Check-in-Assistent.

## Schranken (alle nötig)

1. `ANTHROPIC_API_KEY` in Vercel (Production)
2. Super-Admin: Feature Flag `module.lab_values` **und** `module.lab_ai` an (`/admin/system`)
3. Super-Admin: Funktionen „Laborwerte“ und „Laborbefunde per KI auslesen“ im Tarif bzw. als individuelle Freischaltung
4. Organisation nicht im Testzeitraum (Kostenschutz; in der DB erzwungen)
5. Coach-Organisation: Inhaber/Admin aktiviert unter Einstellungen → „Laborbefunde per KI auslesen“ (persönliche Bereiche von Selbst-Trackern: entfällt)
6. Kunde willigt selbst ein (direkt auf der Laborwerte-Seite; widerrufbar unter Einstellungen → Einwilligungen) – Art. 9 Abs. 2 lit. a DSGVO

Zusätzlich: KI-Kontingent der Organisation je Monat (`ai_requests_month`, Tarif) und max. 5 Auslesungen je 10 Minuten je Person.
Hinweis: Ein Tarif ohne eingetragenes KI-Kontingent gilt als unbegrenzt – vor dem Anhaken der Funktion ein Kontingent setzen.

## Kosten (Claude Sonnet 5.5: 2 $ / 10 $ je Mio. Token, Stand 12/2026)

Je Befund grob 2.000–6.000 Eingabe-Token (Text-PDF weniger, Foto/Scan-Seite mehr) und 1.000–2.500 Ausgabe-Token
→ ca. **0,01–0,04 $ je Befund**. 100 Befunde im Monat ≈ 1–4 $. Tatsächliche Werte zeigt die Anthropic-Konsole.

## Vor der Aktivierung ⚖️

- Wie beim Check-in-Assistenten: AVV mit Anthropic, Anthropic in AVV §7 und Datenschutzerklärung, Drittland (keine
  EU-Verarbeitung verfügbar), DSFA (Gesundheitsdaten + KI), Einwilligungstext (`consent_documents` kind `ai_lab_import`, v1) prüfen lassen.
- **Medizinprodukterecht (MDR):** reine Übertragung ohne Bewertung ist bewusst so gebaut; das bestehende Laborwerte-Modul
  markiert Werte außerhalb des eingetragenen Bereichs – vor Aktivierung zusammen mit dem Modul prüfen lassen.

## Technik

- Migration `supabase/migrations/20261212000400_lab_ai_import.sql` (Flag, Filter in `private.org_entitlements`,
  `organization_ai_settings.lab_import_enabled`, Einwilligungsart + Text, `my_lab_ai_consent()`)
- Anbieter `src/server/ai/index.ts` (`generateLabExtraction`) · Aktionen `src/server/lab-ai-actions.ts` · Status `src/server/lab-ai.ts`
- Prompt/Schema/Prüfung `src/lib/ai/lab-prompt.ts` · Oberfläche `src/components/health/lab-import.tsx`, `lab-ai-forms.tsx`
- Tests: `src/lib/ai/lab-prompt.test.ts`, `tests/rls/lab-ai.test.ts`, `tests/e2e/ki-laborwerte.spec.ts` (gegen `tests/e2e/support/fake-anthropic.mjs`;
  prüft u. a., dass Name, E-Mail und Geburtsdatum nicht übertragen werden und nichts vor der Bestätigung gespeichert wird)

## Erklärungen zu Blutwerten (Fragezeichen)

Neben bekannten Messwerten (Liste in der Laborwerte-Übersicht und im Prüfschritt) zeigt ein Fragezeichen eine kurze,
allgemeine Erklärung, was der Wert misst – ohne Bewertung des eigenen Werts. Funktioniert unabhängig von der KI
(sichtbar, sobald das Laborwerte-Modul aktiv ist). Zuordnung per Bezeichnung/Abkürzung in `src/lib/health/lab-glossary.ts`
(51 gängige Werte, z. B. Ferritin, Hämoglobin, TSH, HbA1c, LDL, CRP, Vitamin D, CK); Texte de/en/tr unter `health.glossary.*`.
Die Texte sollten vor dem Start einmal fachlich gegengelesen werden.
