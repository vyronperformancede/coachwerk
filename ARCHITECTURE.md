# Architektur

## Überblick

```
Browser (PWA, Desktop/Mobil)
   │  HTTPS, Cookies (Supabase-Session, httpOnly)
   ▼
Next.js 16 (App Router, Node-Runtime)
   ├─ src/proxy.ts          CSP-Nonce, Session-Refresh, Login-Umleitung
   ├─ Server Components     Datenabruf im Nutzerkontext (RLS greift)
   ├─ Server Actions        Mutationen: Zod-Validierung + Rechteprüfung
   └─ Route Handlers        Exporte, Auth-Callbacks, (später) Webhooks/Cron
   ▼
Supabase (eigenes Projekt, bevorzugt EU-Region – getrennt von Vialwerk)
   ├─ Postgres + Row Level Security (Mandantentrennung auf DB-Ebene)
   ├─ Auth (E-Mail/Passwort, Verifizierung, TOTP-2FA)
   └─ Storage (private Buckets, signierte URLs) – ab Fortschrittsbilder-Modul
```

## Mandantenmodell

- **Organisation** = Mandant (Coaching-Unternehmen). Ein Nutzer kann Mitglied mehrerer Organisationen sein.
- **Mitgliedschaft** (`organization_members`) trägt die Rolle: `owner`, `coach`, `assistant_coach`, `staff`,
  `nutrition_coach`, `client`, `prospect`.
- **Berechtigungen**: Katalog `permissions`, Standardrechte je Rolle `role_permissions`, individuelle Abweichungen
  `member_permission_overrides`. Owner hat implizit alle Rechte.
- **Kundenzugriff**: Teammitglieder mit `clients.view_all` sehen alle Kunden der Organisation; mit
  `clients.view_assigned` nur zugewiesene (`coach_client_assignments`). Kunden sehen nur den eigenen Datensatz.
- **Super-Admin** (`platform_admins`) hat **keinen** pauschalen Datenzugriff. Ausnahmen nur über befristete,
  begründete `admin_access_grants` (Prozess folgt im Super-Admin-Modul).

Die aktive Organisation wird per Cookie `cw_org` gewählt; die Autorisierung hängt davon **nicht** ab (RLS prüft
jede Zeile).

## Verzeichnisstruktur

```
src/
  app/(public)        öffentliche Website, Rechtstexte
  app/(auth)          Login, Registrierung, Passwort, 2FA, Einladungen
  app/onboarding      Organisation anlegen
  app/app             Coach-Bereich
  app/kunde           Kunden-App
  app/api             Route Handler (Exporte)
  components/ui       Komponentenbibliothek (Design-Tokens aus globals.css)
  components/brand    Logo / White-Label (zentral austauschbar)
  config/brand.ts     Produktname, Icons, Domain
  i18n/               Übersetzungssystem (de = Quelle, typsichere Schlüssel)
  lib/                Supabase-Clients, Validierung, CSV, Rate-Limit
  server/auth.ts      Sitzung, Mitgliedschaft, Berechtigungen (server-only)
supabase/migrations   versionierte SQL-Migrationen inkl. RLS
tests/rls             Integrationstests Mandantentrennung
tests/e2e             Playwright-Browser-Tests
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
