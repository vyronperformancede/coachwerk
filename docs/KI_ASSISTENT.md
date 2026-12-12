# KI-Assistent für Check-ins (Business-Tarif)

Stand: 12.12.2026 · Status: **gebaut, standardmäßig AUS** (kein API-Schlüssel, Schalter aus, in keinem Tarif enthalten).

## Was er kann

Auf der Check-in-Seite (`/app/check-ins/<id>`) erstellt der Coach per Klick einen Entwurf:

- Zusammenfassung des Check-ins (Vergleich mit dem vorherigen Check-in)
- Auffälligkeiten / offene Fragen
- 0–5 Vorschläge für Plananpassungen (Training, Ernährung, Gewohnheiten, Erholung) mit Begründung – setzt der Coach selbst um
- Antwortentwurf an den Kunden – bearbeitbar, wird erst nach Klick „Geprüft – als Feedback senden“ als normales Feedback versendet
- Hinweis, wenn eine ärztliche/fachliche Abklärung nahegelegt werden sollte (keine medizinischen Empfehlungen)

Nichts wird automatisch gesendet. Eingaben und Entwürfe werden **nicht gespeichert**; die Tabelle `ai_usage_events` zählt nur Funktion und Zeitpunkt (Kontingent).

## Datenfluss

Übertragen werden: Fragen + Antworten (Text/Zahlen) des aktuellen und vorherigen Check-ins, Kundennotiz, Ziele, zusammengefasste Kennzahlen seit dem letzten Check-in (Trainingseinheiten, Sätze, Belastung, häufigste Übungen, Rekorde, Gewichtsverlauf, Gewohnheiten-Quote, Ø kcal/Protein, Cardio).

Nicht übertragen: Fotos, Dateien, Sprach-/Videonachrichten, IDs. Vorname, Nachname, E-Mail, Telefon, URLs werden vorher durch Platzhalter (`[PERSON_1]` …) ersetzt und im Entwurf lokal zurückübersetzt (`src/lib/ai/guard.ts`). Enthält der Check-in Begriffe zu Medikamenten, Diagnosen, Therapie, Substanzen oder Dosierungen, wird **nichts** übertragen (`isProhibitedRequest`).

Anbieter: Anthropic Claude API, Modell `claude-sonnet-5-5` (vom Inhaber am 12.12.2026 gewählt; änderbar per `AI_MODEL`), strukturierte Ausgabe (JSON-Schema), serverseitiger Fallback bei Ablehnung (`fallbacks: "default"`).

## Sechs Schranken (alle nötig)

1. `ANTHROPIC_API_KEY` in Vercel (Production) gesetzt
2. Super-Admin: Feature Flag `module.ai_assistant` an (`/admin/system`)
3. Super-Admin: Funktion „KI-Assistent für Check-ins“ im Tarif Business (und ggf. Enterprise) anhaken (`/admin/tarife`) – **erst nach Schritt 2**, sonst erscheint sie schon auf `/preise`
4. Organisation nicht im Testzeitraum (Kostenschutz; in der DB erzwungen)
5. Inhaber/Admin der Organisation aktiviert ihn unter Einstellungen → KI-Assistent (mit Bestätigung der Datenschutzhinweise)
6. Kunde willigt selbst ein (Kunden-App → Einstellungen; widerrufbar unter „Einwilligungen“) – Art. 9 Abs. 2 lit. a DSGVO

Zusätzlich: Kontingent je Monat (Business 300, Enterprise 1.000; in `/admin/tarife` änderbar) und max. 10 Anfragen/Minute je Person.

## Kostenschätzung (Claude API, Preise Stand 12/2026)

Annahme je Entwurf: ca. 2.500 Eingabe-Token, ca. 2.000 Ausgabe-Token (inkl. Denkschritten, Aufwand „medium“).

| Modell | je Entwurf | 30 Kunden (≈170 Entwürfe/Monat) | Kontingent voll (300) |
|---|---|---|---|
| Claude Opus 5.5 – 4 $/20 $ je Mio. Token | ≈ 0,05 $ | ≈ 8,50 $ | ≈ 15 $ |
| Claude Sonnet 5.5 (Standard) – 2 $/10 $ | ≈ 0,025 $ | ≈ 4,25 $ | ≈ 7,50 $ |
| Claude Haiku 5.5 – 0,10 $/0,50 $ | ≈ 0,0013 $ | ≈ 0,22 $ | ≈ 0,40 $ |

Annahme 30 Kunden: wöchentliche Check-ins (≈130/Monat), ≈1,3 Entwürfe je Check-in. Die tatsächlichen Werte zeigt die Anthropic-Konsole; vor dem Start mit 2–3 Pilot-Coaches messen. Modellwechsel ohne Codeänderung über `AI_MODEL`.

## Datenschutz – vor der Aktivierung erledigen ⚖️

- **AVV mit Anthropic** (Data Processing Addendum der kommerziellen Bedingungen) abschließen; Anthropic nutzt API-Daten nicht zum Training.
- **Drittlandübermittlung:** Die Claude API bietet derzeit nur `inference_geo` „global“ oder „us“, **keine EU-Verarbeitung**. Grundlage: EU-US Data Privacy Framework bzw. Standardvertragsklauseln; Transfer Impact Assessment dokumentieren.
- **Unterauftragsverarbeiter-Liste im AVV (docs/legal/avv.md §7)** und **Datenschutzerklärung (§12)** um Anthropic ergänzen. Laut AVV §7 müssen Coaches **vier Wochen vorher** in Textform informiert werden (Widerspruchsrecht). Vorschlag für die Zeile: „Anthropic PBC, USA – KI-Entwürfe für Check-ins (nur nach Aktivierung durch die Organisation und Einwilligung des Kunden; pseudonymisiert, ohne Fotos/Dateien, keine Speicherung der Inhalte durch uns)“.
- Einwilligungstext (Plattform, `consent_documents` kind `ai_processing`, v1) anwaltlich prüfen lassen; bei Änderung neue Version anlegen.
- Datenschutz-Folgenabschätzung (Art. 35 DSGVO) wegen Gesundheitsdaten + KI empfohlen.
- Optional: Zero Data Retention bei Anthropic anfragen.

## Technik

- Migration `supabase/migrations/20261212000200_ai_assistant.sql` (Flag, Filter in `private.org_entitlements`, `organization_ai_settings`, Einwilligungsdokument, `client_ai_consent()`, Kontingente)
- Anbieter: `src/server/ai/index.ts` · Aktionen: `src/server/ai-actions.ts` · Prompt/Schema: `src/lib/ai/checkin-prompt.ts`
- Oberfläche: `src/components/ai/*`, Check-in-Seite, Coach- und Kunden-Einstellungen
- Tests: `src/lib/ai/*.test.ts`, `tests/rls/ai-assistant.test.ts`, `tests/e2e/ki-assistent.spec.ts` (gegen lokalen API-Ersatz `tests/e2e/support/fake-anthropic.mjs`; prüft u. a., dass keine Namen/E-Mails übertragen werden)
