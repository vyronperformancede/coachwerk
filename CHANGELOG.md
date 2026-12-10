# Changelog

## [Unreleased] – Phase 3: Ernährung (2026-12-10)

### Hinzugefügt
- Lebensmittel (eigene + Open Food Facts mit Quellenangabe), Rezepte mit automatischer Nährwertberechnung
- Ernährungsplan-Builder mit Tagestypen, Mahlzeiten, Alternativen, Zielwerten, Versionierung, Druckansicht, Einkaufsliste
- Zuweisung und Coach-Feedback im Kundenprofil
- Ernährungstracker für Kunden: Protokoll, Plan übernehmen, Barcode, Favoriten, Wasser, gespeicherte Mahlzeiten, Einstellungen
- 8 RLS-Tests, 6 Unit-Tests, E2E-Ablauf Ernährung

## [Unreleased] – Phase 2: Training (2026-12-10)

### Hinzugefügt
- Übungsbibliothek (260 eigene Übungen), eigene Übungen mit Video-Link
- Trainingsplan-Builder mit Wochen/Tagen, Drag-and-drop, Autosave, Versionierung, Vorlagen, Druckansicht
- Zuweisung von Programmen an Kunden (optional als individuelle Kopie)
- Workout-Tracker für Kunden inkl. Offline-Erfassung (IndexedDB) und Synchronisierung, Pausen-Timer, Rekorde, Historie
- Unit-Tests für Rekord-/Statistiklogik und Plan-Kalender, E2E-Test für den kompletten Trainingsablauf inkl. Offline-Satz

## [Unreleased] – Phase 1 (2026-12-10)

### Hinzugefügt
- Projektgrundlage: Next.js 16, TypeScript strict, Tailwind 4, Supabase
- Datenmodell: Organisationen, Rollen, Berechtigungen, Kunden-CRM, Einladungen, Aufgaben, Audit, Einwilligungen
- Row Level Security mit 26 Integrationstests
- Authentifizierung inkl. E-Mail-Verifizierung, Passwort-Reset und TOTP-2FA
- Coach-Bereich: Dashboard, Kunden, Aufgaben, Team, Einstellungen
- Kunden-App: Startseite, Einstellungen
- Designsystem Schwarz-Gold, i18n DE/EN, zentrales Branding (Arbeitstitel „VYRON Coaching Suite“)
- Öffentliche Startseite, Rechtstext-Entwürfe, robots/sitemap/Manifest
- E2E-Tests (Playwright, Desktop + Mobile)
