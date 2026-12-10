# Umsetzungsstand

Legende: ✅ fertig und getestet · 🟡 teilweise · ⏳ nicht begonnen · 🔑 externe Zugangsdaten nötig · ⚖️ rechtliche Prüfung nötig

Stand: 2026-12-10 (Ende Phase 1)

| # | Phase (Spezifikation §45) | Status | Anmerkungen |
|---|---|---|---|
| 1 | Projektanalyse und Architektur | ✅ | Vialwerk war aus dieser Umgebung **nicht zugänglich** – Architektur/Design daher nicht abgeglichen. Farbwerte laut Vorgabe |
| 2 | Datenmodell und Migrationen | 🟡 | Fundament + CRM fertig; Modultabellen folgen je Phase |
| 3 | Authentifizierung und Rollen | ✅ | Registrierung, E-Mail-Verifizierung, Login, Passwort-Reset, TOTP-2FA, Einladungen, 7 Rollen, granulare Rechte. Passkeys offen |
| 4 | Mandantentrennung und Sicherheitsregeln | ✅ | RLS auf allen Tabellen, 26 RLS-Tests |
| 5 | Corporate Design und Komponentenbibliothek | ✅ | Tokens, Dark/Light, Komponenten, zentrales Branding (Arbeitstitel). Feinschliff später |
| 6 | Coach-Dashboard | 🟡 | Kennzahlen Kunden/Aufgaben/Wiedervorlagen, Schnellaktionen, Einrichtungsfortschritt. Widgets (sortierbar), Umsatz, Check-ins, Nachrichten, Termine folgen mit den Modulen |
| 7 | Kundenverwaltung | 🟡 | Anlegen, Bearbeiten, Status, Suche/Filter/Sortierung/Pagination, Notizen intern/geteilt, Aufgaben, Einladung, CSV-Import mit Validierung, CSV-Export. Offen: Profilbild, Gruppen-UI, Sammelaktionen, benutzerdefinierte Felder-UI, Kundenübergabe-UI, Vertragsverlängerung |
| 8 | Übungsdatenbank | ⏳ | |
| 9 | Trainingsplan-Builder | ⏳ | |
| 10 | Workout-Tracker | ⏳ | |
| 11–12 | Ernährungsplanung / -tracker | ⏳ | Open-Food-Facts-Lizenz (ODbL) prüfen |
| 13 | Check-ins | ⏳ | |
| 14 | Fortschrittstracking | ⏳ | |
| 15 | Habit- und Aktivitätstracking | ⏳ | |
| 16 | Kommunikation | ⏳ | |
| 17 | Kalender | ⏳ | Google/Microsoft/Zoom 🔑 |
| 18 | Lead-Management | ⏳ | |
| 19 | Vertragsverwaltung | ⏳ | ⚖️ Vorlagen |
| 20 | Stripe Billing | ⏳ | 🔑 Stripe-Testschlüssel |
| 21 | Stripe Connect | ⏳ | 🔑 ⚖️ |
| 22 | Automatisierungen | ⏳ | |
| 23 | Dokumentenbibliothek | ⏳ | |
| 24 | Reporting | ⏳ | |
| 25 | Kunden-App | 🟡 | Startseite mit Aufgaben (abhakbar) und Coach-Hinweisen, Einstellungen, 2FA, Datenexport |
| 26 | Super-Admin-Bereich | ⏳ | Tabellen (Admins, Feature Flags, Ausnahmezugriffe) vorhanden, keine UI |
| 27 | PWA | 🟡 | Manifest + Icons; Service Worker/Offline folgen |
| 28 | KI-Funktionen | ⏳ | bleibt deaktiviert bis datenschutzkonforme Integration freigegeben |
| 29 | Öffentliche Website | 🟡 | Startseite, Impressum/Datenschutz/AGB als **Entwürfe** ⚖️, robots, sitemap, JSON-LD. Weitere Seiten, Preise (ohne Freigabe keine Preise) offen |
| 30 | Datenschutzfunktionen | 🟡 | Export, Löschantrag, Einwilligungstabellen. Löschfristen-Job, Bearbeitungs-UI offen |
| 31–36 | Sicherheitsprüfung, Tests, Deployment, Doku, Abnahme | 🟡 | laufend |

## Getestet

- `pnpm test:rls` – 26 Tests: Organisationsisolierung, IDOR, Rollen (Coach sieht nur Zugewiesene), Owner-Rolle nicht vergebbar, Mass Assignment, Kundennummern, Kundensicht (keine internen Notizen), Einladungen (E-Mail-Bindung, Ablauf, Volljährigkeit), Super-Admin ohne Datenzugriff, Audit-Log, Aufgaben-Rechte des Kunden
- `pnpm test` – CSV-Parser/Export (Formel-Injection)
- `pnpm test:e2e` (Chrome, Desktop + Mobile) – Coach-Registrierung inkl. E-Mail-Verifizierung über Mailpit, Login-Sperre vor Bestätigung, Onboarding, Kunde anlegen, Notizen, Aufgabe, Einladungslink, Kunden-Registrierung + Annahme, Kunde sieht nur Freigegebenes, kein Zugriff auf Coach-Bereich, Schutz geschützter Bereiche, mobile Startseite ohne horizontales Scrollen
- `pnpm typecheck`, `pnpm lint`, `pnpm build` erfolgreich

## Nicht automatisiert getestet

- 2FA-Einrichtung und -Abfrage im Browser (manuell zu prüfen; Logik von Supabase Auth)
- Passwort-Reset-Ablauf im Browser
- Team-Einladung und Rechte-Overrides über die UI (DB-Regeln sind getestet)

## Externe Voraussetzungen

| Was | Wofür | Status |
|---|---|---|
| Supabase-Projekt (EU-Region), eigene Schlüssel | Produktion/Staging | 🔑 offen |
| SMTP-Anbieter (EU) | E-Mails in Produktion (lokal: Mailpit) | 🔑 offen; Einladungslinks werden derzeit angezeigt statt versendet |
| Hosting (z. B. Vercel EU oder eigener Server) | Deployment | offen |
| Stripe-Konto (Testmodus) | Phase 20/21 | 🔑 offen |
| Finales Logo/Name | Branding | wird nachgereicht |
| Juristische Prüfung | Impressum, Datenschutz, AGB, AVV, Vertragsvorlagen | ⚖️ offen |
