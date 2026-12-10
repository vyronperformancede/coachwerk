# Datenschutz (DSGVO) – Konzept und Rollenverteilung (Entwurf)

> Entwurf zur fachkundigen Prüfung. Keine Rechtsberatung.

## Rollenverteilung

| Verarbeitung | Verantwortlicher | Plattform-Betreiber (VYRON) |
|---|---|---|
| Konten und Verträge der Coaches, Abrechnung des Abonnements, Website | VYRON | Verantwortlicher |
| Kundendaten, die ein Coach in seinem Arbeitsbereich verarbeitet (Profile, Pläne, Check-ins, Gesundheitsangaben, Bilder) | jeweiliger Coach bzw. Coaching-Unternehmen | **Auftragsverarbeiter** (Art. 28) – AVV mit jedem Coach erforderlich |
| Konto der Kundin/des Kunden (Login-Daten) | VYRON (Plattformkonto) und Coach (Coaching-Beziehung) – Abgrenzung juristisch prüfen | – |
| Sicherheitsprotokolle, Missbrauchsabwehr | VYRON | Verantwortlicher (berechtigtes Interesse) |
| Optionale Vialwerk-Verknüpfung | getrennt, nur nach separater Einwilligung | – |

## Datenschutz-Folgenabschätzung (Art. 35)

Wahrscheinlich erforderlich: systematische Verarbeitung von Gesundheitsdaten (Art. 9) einer potenziell großen Zahl
Betroffener auf einer Plattform. Empfehlung: DSFA vor Livegang durchführen (VYRON für die Plattform; Coaches ggf. für
ihre Verarbeitung, unterstützt durch Plattform-Dokumentation).

## Umgesetzt (Phase 1)

- Mandantentrennung auf Datenbankebene, rollenbasierte Rechte, Trennung interner/kundensichtbarer Notizen
- Versionierte Einwilligungsdokumente (`consent_documents`) und Einwilligungsnachweise (`consent_records`, mit Widerrufszeitpunkt)
- Datenexport der eigenen Daten als JSON (Einstellungen → Datenschutz)
- Löschantrag (`privacy_requests`), Bearbeitung durch berechtigte Personen
- Nur volljährige Kunden (Bestätigung bei Registrierung und Einladung)
- Keine Analytics, keine Tracking-Cookies, Schrift lokal gebündelt
- Keine sensiblen Inhalte in Audit-Logs, URLs oder Fehlermeldungen

## Offen

- Einwilligungsabfrage für Gesundheitsdaten im Kunden-Onboarding (Anamnese-Modul)
- Automatisierte Löschfristen (Job), Bearbeitungsoberfläche für Datenschutzanfragen im Coach- und Admin-Bereich
- Unterauftragnehmerliste (Hosting, Supabase, Stripe, E-Mail) nach Anbieterwahl
- AVV-Vorlage, Datenschutzerklärung und AGB juristisch prüfen (`docs/legal/*` sind Entwürfe)
- Verschlüsselung gespeicherter Daten: Supabase verschlüsselt at rest; zusätzliche Feldverschlüsselung für besonders sensible Freitexte prüfen
