# Architektur

## Überblick

```
Browser (PWA, Desktop/Mobil; Service Worker, IndexedDB für Offline-Workouts)
   │  HTTPS, Cookies (Supabase-Session, SameSite=Lax, Secure)
   ▼
Next.js 16 (App Router, Node-Runtime)
   ├─ src/proxy.ts          CSP-Nonce, Session-Refresh, Login-Umleitung, no-store für geschützte Bereiche
   ├─ Server Components     Datenabruf im Nutzerkontext (RLS greift)
   ├─ Server Actions        Mutationen: Zod-Validierung + Rechteprüfung (+ RLS)
   └─ Route Handlers        Datei-Upload/-Abruf, Exporte, ICS, Auth-Callbacks,
                            Stripe-Webhooks, /api/jobs/run (Cron), /api/health
   ▼
Supabase (eigenes Projekt, EU-Region – getrennt von Vialwerk)
   ├─ Postgres + Row Level Security (Mandantentrennung), RPCs für zustandsändernde Abläufe
   ├─ Auth (E-Mail/Passwort, Verifizierung, TOTP-2FA)
   ├─ Storage (privater Bucket client-files, Signed URLs mit kurzer Laufzeit)
   └─ Realtime (Nachrichten; RLS-gefiltert)

Externe Dienste (optional, per Umgebungsvariable): Stripe (Testmodus), SMTP, Web-Push (VAPID),
Open Food Facts. KI-Anbieter: vorbereitet, deaktiviert.
```

## Mandantenmodell

- **Organisation** = Mandant (Coaching-Unternehmen). Ein Nutzer kann Mitglied mehrerer Organisationen sein.
- **Mitgliedschaft** (`organization_members`) trägt die Rolle: `owner`, `coach`, `assistant_coach`, `staff`,
  `nutrition_coach`, `client`, `prospect`.
- **Berechtigungen**: Katalog `permissions`, Standardrechte je Rolle `role_permissions`, individuelle Abweichungen
  `member_permission_overrides`. Owner hat implizit alle Rechte.
- **Kundenzugriff**: Teammitglieder mit `clients.view_all` sehen alle Kunden der Organisation; mit
  `clients.view_assigned` nur zugewiesene (`coach_client_assignments`). Kunden sehen nur den eigenen Datensatz.
- **Super-Admin** (`platform_admins`, nur mit 2FA/aal2) hat **keinen** Zugriff auf Kundendaten, sondern nur
  Zählwerte und Plattformfunktionen. Die Tabelle `admin_access_grants` für befristete, begründete Ausnahmezugriffe
  existiert; Antrags-/Freigabeprozess und Oberfläche sind bewusst nicht gebaut – der Zugriff bleibt gesperrt.
- **Demo-Organisationen** (`organizations.is_demo`) werden von Plattform-Kennzahlen ausgeschlossen.

Die aktive Organisation wird per Cookie `cw_org` gewählt; die Autorisierung hängt davon **nicht** ab (RLS prüft
jede Zeile).

## Verzeichnisstruktur

```
src/
  app/(public)        öffentliche Website, Rechtstexte
  app/(auth)          Login, Registrierung, Passwort, 2FA, Einladungen
  app/onboarding      Organisation anlegen
  app/sicherheit      2FA-Einrichtung unabhängig von einer Organisation
  app/app             Coach-Bereich
  app/kunde           Kunden-App
  app/admin           Super-Admin-Bereich
  app/bewerbung       öffentliche Bewerbungs-/Lead-Formulare
  app/api             Route Handler (Dateien, Exporte, Webhooks, Jobs, Health)
  components/ui       Komponentenbibliothek (Design-Tokens aus globals.css)
  components/brand    Logo / White-Label (zentral austauschbar)
  config/brand.ts     Produktname, Icons, Domain
  i18n/               Übersetzungssystem (de = Quelle, typsichere Schlüssel)
  lib/                reine Logik (Validierung, CSV, Zeitreihen, e1RM, Kalender, Env-Prüfung …), Supabase-Clients
  server/             server-only: Auth/Rechte, Datenabruf je Modul, Server Actions, Jobs, E-Mail, Push,
                      Stripe-Webhooks, Health-Check, KI-Gateway (deaktiviert)
supabase/migrations   versionierte SQL-Migrationen inkl. RLS
scripts/              Env-Prüfung, Demo-Daten, Icons, Übungsbibliothek
tests/rls             Integrationstests Mandantentrennung und Datenbankregeln
tests/e2e             Playwright-Browser-Tests inkl. Barrierefreiheit
```

## Designsystem

Farben ausschließlich als CSS-Variablen in `src/app/globals.css` (Dark Mode Standard, Light Mode via
`data-theme="light"`). White-Label überschreibt `--cw-accent` pro Organisation (`BrandStyle`, nur validierte Hex-Werte).
Schrift: Inter, lokal gebündelt (keine Google-Fonts-Anfragen, DSGVO).

## Entscheidungen

| Entscheidung | Begründung |
|---|---|
| Supabase statt eigenem Auth/Backend | RLS auf DB-Ebene, Auth inkl. 2FA, EU-Region, Storage – deckt Sicherheitsanforderungen mit wenig eigenem Code |
| Server Actions + RLS | Doppelte Absicherung: Rechteprüfung in der App **und** in der Datenbank |
| Eigenes i18n statt Bibliothek | wenige Abhängigkeiten, typsichere Schlüssel |
| `cacheComponents` deaktiviert | nahezu alle Seiten sind nutzerspezifisch/dynamisch |
| Vialwerk-Stack nicht geprüft | Vialwerk ist aus dieser Umgebung nicht zugänglich (siehe IMPLEMENTATION_STATUS) |

## Hintergrundjobs und Benachrichtigungen

Ein Cron-Aufruf von `/api/jobs/run` (Bearer-Secret) startet idempotente Datenbankfunktionen: fällige Check-ins,
Vertragslebenszyklus, Automatisierungs-Queue (Duplikatschutz über `dedupe_key`, Ruhezeiten, Backoff),
E-Mail-Ausgang (`email_outbox`, generische Betreffzeilen), Push-Ausgang, Aufbewahrungsfristen und Aufräumen
verwaister Uploads. Ohne SMTP bzw. VAPID bleiben E-Mails/Push im Ausgang bzw. deaktiviert – es wird kein Versand
vorgetäuscht.

## Offline und PWA

Der Service Worker cached nur Build-Dateien, Icons und die Offline-Seite. Workouts werden während des Trainings in
IndexedDB gehalten und nach Verbindungsaufbau idempotent synchronisiert (Sitzungs- und Satz-IDs werden im Client
erzeugt, erneutes Senden überschreibt denselben Datensatz statt ihn zu verdoppeln). Beim Logout werden lokale Daten und Caches gelöscht (`Clear-Site-Data`).

## Integrationen

| Integration | Stand |
|---|---|
| Stripe Billing | umgesetzt, nur Testmodus (`src/lib/stripe.ts`, `src/server/stripe-webhook.ts`) |
| Stripe Connect | vorbereitet, per `STRIPE_CONNECT_ENABLED` gesperrt bis zur rechtlichen Prüfung |
| SMTP | umgesetzt (`src/server/email.ts`), Anbieter offen |
| Web-Push | umgesetzt (`src/server/push.ts`), VAPID-Schlüssel nötig |
| Open Food Facts | umgesetzt mit Quellenangabe, abschaltbar |
| KI-Assistent | Gateway vorbereitet (`src/server/ai`), ohne freigegebenen Anbieter deaktiviert |
| Google/Microsoft-Kalender, Zoom/Meet | nicht umgesetzt; ICS-Export und manuelle Meeting-Links |
| Apple Health, Health Connect, Garmin, Fitbit, Strava, Shopify, Vialwerk | nicht umgesetzt (siehe ROADMAP.md) |
