# VYRON Coaching Suite (Arbeitstitel, Projektname: Coachwerk)

Mandantenfähige Coaching-Plattform (SaaS) für Online-Coaches, Personal Trainer, Ernährungscoaches,
Coaching-Teams und deren Kundinnen und Kunden. Teil der VYRON-Produktfamilie.

> **Status:** in Entwicklung. Welche Module fertig, getestet oder offen sind, steht ausschließlich in
> [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, RLS) ·
Zod · Vitest · Playwright. Stripe (nur Testmodus) folgt in Phase 20.

## Schnellstart (lokal)

Voraussetzungen: Node 22+, pnpm 10, Docker.

```bash
pnpm install
pnpm db:start            # lokaler Supabase-Stack (Postgres, Auth, Mailpit, Storage)
pnpm db:reset            # Migrationen anwenden
cp .env.example .env.local   # Werte aus `pnpm supabase status` eintragen
pnpm dev                 # http://localhost:3000
```

E-Mails (Bestätigung, Passwort-Reset) landen lokal in Mailpit: http://127.0.0.1:54324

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
| [SECURITY.md](SECURITY.md) | Sicherheitskonzept |
| [PRIVACY.md](PRIVACY.md) | Datenschutz/DSGVO, Rollenverteilung |
| [FEATURES.md](FEATURES.md) | Funktionsübersicht |
| [TESTING.md](TESTING.md) | Teststrategie |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Umgebungen, Deployment, Backup |
| [STRIPE_SETUP.md](STRIPE_SETUP.md) | Stripe (Testmodus) |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | ehrlicher Umsetzungsstand |
| [ROADMAP.md](ROADMAP.md) / [CHANGELOG.md](CHANGELOG.md) | Planung und Änderungen |

## Branding

Produktname und Logo sind Platzhalter. Alles Markenbezogene liegt zentral in
`src/config/brand.ts`, `src/components/brand/logo.tsx` und `public/icons/` (PNG-Icons mit `pnpm icons` neu erzeugen).
