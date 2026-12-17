# A-I-1 by VYRON (Projektname: Coachwerk)

Mandantenfähige All-in-One-Fitness-Plattform (SaaS) für Selbst-Tracker, Online-Coaches, Personal Trainer, Ernährungscoaches,
Coaching-Teams und deren Kundinnen und Kunden. Teil der VYRON-Produktfamilie.

> **Status:** in Entwicklung. Welche Module fertig, getestet oder offen sind, steht ausschließlich in
> [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, RLS) ·
Zod · Vitest · Playwright · Stripe (Billing + Connect vorbereitet, nur Testmodus) · Nodemailer (SMTP) · Web-Push (VAPID).

## Schnellstart (lokal)

Voraussetzungen: Node 22+, pnpm 10, Docker.

```bash
pnpm install
pnpm db:start            # lokaler Supabase-Stack (Postgres, Auth, Mailpit, Storage)
pnpm db:reset            # Migrationen anwenden
cp .env.example .env.local   # Werte aus `pnpm supabase status` eintragen
pnpm dev                 # http://localhost:3000
```

E-Mails (Bestätigung, Passwort-Reset, Einladungen, Benachrichtigungen) landen lokal in Mailpit: http://127.0.0.1:54324

Weitere Befehle:

```bash
pnpm db:types            # TypeScript-Typen aus der lokalen Datenbank erzeugen (nach jeder Migration)
pnpm env:check           # Umgebungsvariablen prüfen (gibt keine Werte aus)
pnpm demo:seed           # Demo-Organisation mit fiktiven Daten anlegen (nur lokal/Staging), --remove entfernt sie
curl -X POST -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/jobs/run   # Hintergrundjobs manuell auslösen
```

Der erste Plattform-Admin wird per SQL eingetragen (siehe DEPLOYMENT.md); der Admin-Bereich `/admin` verlangt 2FA.

## Tests

```bash
pnpm typecheck     # TypeScript
pnpm lint          # ESLint
pnpm test          # Unit-Tests
pnpm test:rls      # Mandantentrennung/RLS gegen lokalen Supabase-Stack
pnpm build && pnpm start &   # dann:
PW_CHANNEL=chrome pnpm test:e2e   # Browser-Tests (Desktop + Mobile)
```

## Dokumentation

| Datei | Inhalt |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Aufbau, Schichten, Mandantenmodell |
| [DATABASE.md](DATABASE.md) | Datenmodell, Migrationen, RLS |
| [SECURITY.md](SECURITY.md) | Sicherheitskonzept, Rollen und Berechtigungen |
| [PRIVACY.md](PRIVACY.md) | Datenschutz/DSGVO, Rollenverteilung |
| [FEATURES.md](FEATURES.md) | Funktionsübersicht |
| [TESTING.md](TESTING.md) | Teststrategie |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Umgebungen, Umgebungsvariablen, Deployment, Jobs, Monitoring, Backup, Go-live-Checkliste |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Fehlerbehebung in Entwicklung und Betrieb |
| [STRIPE_SETUP.md](STRIPE_SETUP.md) | Stripe (Testmodus) |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | ehrlicher Umsetzungsstand |
| [ABSCHLUSSBERICHT.md](ABSCHLUSSBERICHT.md) | Abnahmebericht: implementiert, getestet, offen, Voraussetzungen |
| [ROADMAP.md](ROADMAP.md) / [CHANGELOG.md](CHANGELOG.md) | Planung und Änderungen |

## Branding

Produktname und Logo sind Platzhalter. Alles Markenbezogene liegt zentral in
`src/config/brand.ts`, `src/components/brand/logo.tsx` und `public/branding/` (aus dem Branding-Paket mit `pnpm icons <paketordner>` übernehmen; Logos nur unverändert oder proportional verkleinert). Auth-E-Mail-Vorlagen: `node scripts/auth-email-templates.mjs [--apply]`.
