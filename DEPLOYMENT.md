# Deployment

Stand 10.12.2026: **Vorschau** auf Vercel (Hobby, Region fra1) mit eigenem Supabase-Projekt (Free, Frankfurt), Stripe im Testmodus.
E-Mail-Versand (SMTP) und Cron für `/api/jobs/run` sind noch nicht eingerichtet. Ein öffentliches Deployment (Supabase-Projekt, Hosting, DNS)
erfolgt erst nach ausdrücklicher Freigabe. Kostenpflichtige Tarife (Supabase Pro, Vercel Pro, SMTP-Anbieter) werden
nicht ohne Freigabe gebucht.

## Umgebungen

| Umgebung | Datenbank | Stripe | E-Mail |
|---|---|---|---|
| development | lokaler Supabase-Stack (Docker) | Testmodus | Mailpit (Port 54325) |
| staging / Vorschau | eigenes Supabase-Projekt (EU) | Testmodus | SMTP mit Test-Absender |
| production | eigenes Supabase-Projekt (EU), **getrennt von Vialwerk** | Live erst nach Freigabe | SMTP |

Jede Umgebung hat eigene Schlüssel. Demo- oder Testdaten nie in Produktion einspielen
(`supabase db push` führt keine Seeds aus).

## Umgebungsvariablen

Vorlage: `.env.example`. Werte nur in den Umgebungseinstellungen des Hostings hinterlegen, nie im Repository.
Prüfung vor jedem Deployment (gibt nur Namen und Befunde aus, keine Werte):

```bash
pnpm env:check                                              # liest .env.local
node --env-file=.env.production scripts/check-env.mjs --production
```

| Variable | Pflicht | Sichtbar im Browser | Zweck |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | ja | ja | Öffentliche URL (`https://coachwerk.vyronshop.de`), für Links, Canonicals, Sitemap |
| `NEXT_PUBLIC_SUPABASE_URL` | ja | ja | Supabase-Projekt-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ja | ja | Öffentlicher Schlüssel (RLS greift) |
| `SUPABASE_SERVICE_ROLE_KEY` | ja | **nein** | Nur für Webhooks, Jobs, Admin-Prozesse; umgeht RLS |
| `CRON_SECRET` | ja | nein | Bearer-Token für `/api/jobs/run`, mind. 32 Zeichen (`openssl rand -hex 32`) |
| `TRUSTED_PROXY_HOPS` | nein (1) | nein | Anzahl eigener Proxys vor der App (Vercel: 1), für Rate-Limits |
| `STRIPE_SECRET_KEY` | für Abrechnung | nein | Nur `sk_test_…`, solange keine Freigabe vorliegt |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | für Abrechnung | ja | `pk_test_…`, Modus muss zum Secret Key passen |
| `STRIPE_WEBHOOK_SECRET` | für Abrechnung | nein | Signatur von `/api/stripe/webhook` |
| `STRIPE_PORTAL_CONFIGURATION_ID` | empfohlen | nein | Eigene Kundenportal-Konfiguration (`bpc_…`) |
| `STRIPE_CONSUMER_PORTAL_CONFIGURATION_ID` | optional | nein | Kundenportal für Nutzer-Abos (`bpc_…`, Tarifwechsel nur zwischen Basic/Plus/Premium); ohne Angabe gilt die Coach-Konfiguration |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | nur mit Connect | nein | Signatur von `/api/stripe/connect-webhook` |
| `STRIPE_CONNECT_ENABLED` | nein (false) | nein | Erst nach rechtlicher/steuerlicher Prüfung auf `true` |
| `BILLING_ALLOW_LIVE` | nein (false) | nein | Live-Schlüssel werden ohne `true` ignoriert; nur mit Freigabe |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | in Produktion | nein | E-Mail-Versand der Plattform; leer = E-Mails bleiben im Ausgang |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | nein | öffentlicher Schlüssel ja | Web-Push; `npx web-push generate-vapid-keys` (kostenlos, lokal) |
| `AI_PROVIDER`, `AI_API_KEY` | nein | nein | KI bleibt aus, bis eine datenschutzkonforme Integration freigegeben ist |
| `OPEN_FOOD_FACTS_ENABLED`, `OPEN_FOOD_FACTS_BASE_URL` | nein | nein | Lebensmittelsuche (ODbL, Quellenangabe wird angezeigt) |

## Supabase-Projekt (Produktion oder Vorschau)

1. Neues Projekt in einer EU-Region (z. B. Frankfurt) anlegen. Nicht das Vialwerk-Projekt verwenden.
2. **Auth → URL Configuration:** Site-URL `https://coachwerk.vyronshop.de`, Redirect-URLs `https://coachwerk.vyronshop.de/**`
   (für Vorschau-Deployments zusätzlich deren Domain).
3. **Auth → Providers → E-Mail:** Bestätigung an, Mindestpasswortlänge 10, „Secure email change“ an.
   **Auth → MFA:** TOTP an (Super-Admin-Bereich verlangt AAL2).
4. **Auth → SMTP:** eigenen SMTP-Anbieter eintragen (der eingebaute Versand ist stark limitiert).
   **Auth → Templates:** Die Standardvorlagen funktionieren (PKCE-Code landet auf `/auth/confirm`). Empfohlen, weil
   robuster gegen Link-Scanner in Mailprogrammen: Links auf `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<typ>`
   umstellen (wird ebenfalls unterstützt). Texte auf Deutsch, Betreffzeilen ohne personenbezogene Inhalte.
5. Migrationen einspielen:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push          # wendet supabase/migrations/* an, keine Seeds
   ```
   Der Storage-Bucket `client-files` (privat, 50 MB, MIME-Whitelist) wird per Migration angelegt.
   Neue Supabase-Projekte geben den API-Rollen in `public` standardmäßig keine Rechte mehr; die erste Migration
   (`20261210000050_api_default_privileges.sql`) stellt das von der App erwartete Verhalten her (Schutz über RLS).
   Ohne direkten Datenbankzugang lassen sich die Migrationen auch über die Management-API
   (`POST /v1/projects/<ref>/database/query`) einspielen; dann je Migration einen Eintrag in
   `supabase_migrations.schema_migrations` schreiben, damit ein späteres `db push` sie als erledigt erkennt.
6. Ersten Super-Admin setzen (SQL-Editor, nach Registrierung des Kontos):
   `insert into public.platform_admins (user_id) values ('<user-uuid>');`
   Der Admin-Bereich ist erst nach Anmeldung mit zweitem Faktor (TOTP, AAL2) zugänglich.
7. Tarife, Preise und Limits im Super-Admin-Bereich pflegen. **Keine endgültigen Preise ohne Freigabe.**

## Hosting

Node 22, pnpm 10. Beliebiger Node-Host oder Vercel (Region `fra1`).

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start            # Port über PORT
```

- Vercel: Framework „Next.js“, Build-Befehl `pnpm build`, Umgebungsvariablen je Umgebung (Production/Preview) getrennt.
  Hinweis: Der kostenlose Hobby-Tarif ist laut Vercel nur für nicht-kommerzielle Nutzung gedacht und erlaubt Cron nur
  täglich; für den kommerziellen Betrieb ist Vercel Pro nötig (kostenpflichtig, Freigabe erforderlich) oder ein anderer Host.
- Dateien, die zur Laufzeit gelesen werden (`docs/legal/*`, `CHANGELOG.md`), sind per `outputFileTracingIncludes`
  in `next.config.ts` eingebunden.
- DNS: `coachwerk.vyronshop.de` als CNAME auf das Hosting, TLS erzwingen. HSTS und CSP setzt die App selbst
  (`next.config.ts`, `src/proxy.ts`).

## Stripe (Testmodus)

Details in `STRIPE_SETUP.md`. Kurz: Webhook-Endpunkte `https://<domain>/api/stripe/webhook` (Abos der Plattform) und
`https://<domain>/api/stripe/connect-webhook` (nur mit Connect) im Stripe-Dashboard (Testmodus) anlegen und die
Signatur-Secrets als Umgebungsvariablen setzen. Keine Gesundheits-, Trainings- oder Ernährungsdaten in Metadaten.

## Hintergrundjobs

Zentraler Systemjob: `POST /api/jobs/run` mit `Authorization: Bearer <CRON_SECRET>`, alle 5–15 Minuten.
Er führt idempotent aus: fällige Check-ins, Vertragslebenszyklus, zeitgesteuerte Automatisierungen,
Benachrichtigungs-Queue (Duplikatschutz, Ruhezeiten, Backoff, max. 5 Versuche), E-Mail-Ausgang, Web-Push,
Aufbewahrungsfristen (`run_retention`, Support-Tickets) und Aufräumen verwaister Uploads.

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://coachwerk.vyronshop.de/api/jobs/run
```

Möglichkeiten, ohne zusätzliche Kosten zu takten:

- **Supabase `pg_cron` + `pg_net`** (im Supabase-Projekt enthalten). Secret im Vault ablegen, nicht im SQL-Text:
  ```sql
  select vault.create_secret('<CRON_SECRET>', 'coachwerk_cron_secret');
  select cron.schedule('coachwerk-jobs', '*/10 * * * *', $$
    select net.http_post(
      url := 'https://coachwerk.vyronshop.de/api/jobs/run',
      headers := jsonb_build_object('Authorization', 'Bearer ' ||
        (select decrypted_secret from vault.decrypted_secrets where name = 'coachwerk_cron_secret'))
    );
  $$);
  ```
- Ein externer Scheduler oder Vercel Cron (Pro). GitHub-Actions-Schedules verbrauchen bei privaten Repos
  Freiminuten und sind deshalb nicht empfohlen.

## Monitoring

- `GET /api/health` – öffentlich, ohne interne Details: `{"status":"ok|degraded|down","checks":{"app","database","auth"},"maintenance"}`.
  HTTP 503 bei `down`. Für einen Uptime-Monitor geeignet (Intervall ≥ 1 min).
- `/status` – öffentliche Statusseite mit derselben Live-Prüfung (ohne Verlauf).
- Logs: Hosting-Logs und Supabase-Logs. Die App schreibt keine Gesundheits- oder Zahlungsdetails in Logs.
- Fehlertracking (z. B. Sentry) ist nicht eingebaut; vor Einsatz AV-Vertrag und Datenminimierung prüfen.

## CI

`.github/workflows/ci.yml`: Lint, Typecheck, Unit-Tests, Build und `pnpm audit` bei Push auf `main` und bei PRs.
RLS-Tests mit lokalem Supabase laufen nur manuell (`workflow_dispatch`, Option „rls“), um Actions-Minuten zu sparen.
E2E-Tests laufen lokal (siehe `TESTING.md`).

## Backup und Wiederherstellung

- Supabase Free: keine abrufbaren automatischen Backups. Supabase Pro: tägliche Backups (7 Tage), optional
  Point-in-Time-Recovery – beides kostenpflichtig, Freigabe nötig.
- Ergänzend (empfohlen, unabhängig vom Tarif): regelmäßiger logischer Dump, verschlüsselt in EU-Speicher:
  ```bash
  npx supabase db dump --db-url "$DB_URL" -f schema.sql
  npx supabase db dump --db-url "$DB_URL" --data-only -f data.sql
  # Storage-Dateien (Bucket client-files) separat sichern, z. B. per S3-kompatibler Schnittstelle.
  ```
- **Wiederherstellungstest (vierteljährlich):** Dump in ein Staging-Projekt einspielen, `pnpm test:rls` gegen eine
  lokale Kopie laufen lassen, Stichprobe von Login, Kundenliste und Dateiabruf; Ergebnis mit Datum dokumentieren.

## Rollback

- App: vorheriges Deployment im Hosting erneut aktivieren (Vercel: „Promote to Production“) oder vorherigen Commit bauen.
- Datenbank: Migrationen sind vorwärtsgerichtet. Vor jeder Migration in Produktion einen Dump ziehen; bei Problemen
  eine korrigierende Migration ausrollen, statt Tabellen manuell zu ändern.
- Wartungsmodus im Super-Admin-Bereich aktivieren, wenn Nutzer während eines Eingriffs informiert werden sollen.

## Domain-Umzug (z. B. auf a-i-1.de)

Ziel: Neue Domain wird die einzige Adresse; die alte (`coachwerk.vyronshop.de`) leitet dauerhaft (301) weiter,
damit Links und Google-Platzierungen erhalten bleiben. `/api` wird bewusst **nicht** weitergeleitet
(Stripe-Webhooks und Cron folgen keinen Weiterleitungen) und läuft unter der alten Adresse weiter.

1. Vercel → Projekt → Domains: `a-i-1.de` hinzufügen, `www.a-i-1.de` als Weiterleitung auf `a-i-1.de`.
   Alte Domain **nicht** entfernen.
2. DNS beim Registrar: die von Vercel angezeigten Einträge (A-Eintrag für `@`, CNAME für `www`) setzen.
   MX/SPF/DKIM-Einträge der Postfächer nicht anfassen. Warten, bis Vercel „Valid Configuration“ und ein Zertifikat zeigt.
3. Supabase → Auth → URL Configuration: Site-URL `https://a-i-1.de`, Redirect-URLs `https://a-i-1.de/**` ergänzen
   (alte Einträge vorerst behalten). Danach `node scripts/auth-email-templates.mjs --apply` mit neuer `NEXT_PUBLIC_SITE_URL`.
4. Vercel-Umgebungsvariablen (Production): `NEXT_PUBLIC_SITE_URL=https://a-i-1.de`, `LEGACY_HOSTS=coachwerk.vyronshop.de`,
   ggf. `MAIL_FROM`. Neu deployen (Redirects werden beim Build erzeugt).
5. `src/config/brand.ts` → `defaultUrl` auf die neue Domain setzen (Fallback, Open-Food-Facts-User-Agent).
6. Prüfen: alte Adresse liefert 301 mit Pfad, neue Seite hat Canonical/Sitemap auf neuer Domain, Login, Registrierung,
   Passwort-Mail, Google-Login, Stripe-Checkout-Rücksprung.
7. Stripe (Live): Webhook-Endpunkt auf `https://a-i-1.de/api/stripe/webhook` umstellen (Connect-Endpunkt ebenso);
   bis dahin läuft er über die alte Adresse weiter. Kundenportal-/Branding-Links in Stripe aktualisieren.
8. Google Search Console: neue Domain als Domain-Property bestätigen, Sitemap einreichen, für die alte Property
   „Adressänderung“ melden.
9. Erst jetzt Passkeys aktivieren (RP-ID = neue Domain, siehe Passkey-PR).

## Go-live-Checkliste

Technik
- [ ] `node --env-file=<datei> scripts/check-env.mjs --production` ohne Fehler (mit Produktionswerten)
- [ ] Lint, Typecheck, Unit-, RLS- und E2E-Tests grün auf dem freizugebenden Commit
- [ ] Migrationen per `db push` eingespielt, Super-Admin mit TOTP eingerichtet
- [ ] Auth-URLs, SMTP und E-Mail-Vorlagen in Supabase gesetzt; Registrierung und Passwort-Reset einmal real getestet
- [ ] Cron für `/api/jobs/run` eingerichtet und ein Lauf im Admin-Bereich sichtbar
- [ ] `/api/health` liefert `ok`; Uptime-Monitor eingerichtet
- [ ] Backup-Weg festgelegt und ein Wiederherstellungstest durchgeführt
- [ ] Stripe-Webhooks im Testmodus angelegt und mit `stripe trigger` geprüft
- [ ] Web-Push mit echten VAPID-Schlüsseln auf iOS/Android/Desktop getestet (optional)

Recht und Freigaben (vor Live-Zahlungen und öffentlichem Start)
- [x] Impressum, Datenschutzerklärung, AGB, AV-Vertrag aktiv (11.12.2026; anwaltliche Prüfung empfohlen)
- [ ] Rolle der Plattform, Haftung, Zahlungsflüsse, Steuern und Stripe-Zulässigkeit (insb. Connect) geprüft
- [ ] Endgültige Preise freigegeben und im Super-Admin-Bereich gepflegt
- [ ] AV-Verträge mit Supabase, Hosting und SMTP-Anbieter abgeschlossen; Verzeichnis der Verarbeitungstätigkeiten
- [ ] Ausdrückliche Freigabe für Live-Schlüssel (`BILLING_ALLOW_LIVE`) und ggf. `STRIPE_CONNECT_ENABLED`
- [ ] Externer Penetrationstest (empfohlen, kostenpflichtig)
