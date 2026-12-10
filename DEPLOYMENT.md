# Deployment (Vorbereitung)

## Umgebungen

| Umgebung | Datenbank | Stripe | E-Mail |
|---|---|---|---|
| development | lokaler Supabase-Stack (Docker) | Testmodus | Mailpit |
| staging | eigenes Supabase-Projekt (EU) | Testmodus | SMTP (Test-Absender) |
| production | eigenes Supabase-Projekt (EU), **getrennt von Vialwerk** | Live erst nach Freigabe | SMTP |

Jede Umgebung hat eigene Schlüssel (`.env.example`). Demo-Daten nie in Produktion.

## Schritte (Produktion)

1. Supabase-Projekt in EU-Region anlegen; Auth: E-Mail-Bestätigung an, Mindestpasswortlänge 10, TOTP an,
   Site-URL `https://coachwerk.vyronshop.de`, Redirect-URL `https://coachwerk.vyronshop.de/**`, SMTP hinterlegen.
2. E-Mail-Vorlagen anpassen (Bestätigung/Reset verweisen auf `/auth/confirm`).
3. `supabase link --project-ref …` und `supabase db push`.
4. Hosting: Node 22, `pnpm install --frozen-lockfile && pnpm build && pnpm start` (oder Vercel, Region Frankfurt).
5. Umgebungsvariablen setzen (Service-Role-Key nur serverseitig). Für Web-Push einmalig `npx web-push generate-vapid-keys` ausführen und `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` setzen (ohne diese bleibt Push deaktiviert). `TRUSTED_PROXY_HOPS` = Anzahl eigener Proxys vor der App (Vercel: 1).
6. DNS `coachwerk.vyronshop.de` → Hosting, TLS erzwingen.

## Backup und Wiederherstellung

- Supabase: tägliche Backups (Pro-Plan, kostenpflichtig – Freigabe nötig), optional Point-in-Time-Recovery.
- Zusätzlich: nächtlicher `pg_dump` in verschlüsselten EU-Object-Storage (Job folgt mit Hintergrundjobs).
- Wiederherstellungstest: vierteljährlich Dump in Staging einspielen und RLS-Tests dagegen laufen lassen.

## Hintergrundjobs

Zentraler Systemjob: `POST /api/jobs/run` mit Header `Authorization: Bearer <CRON_SECRET>` (mind. 32 Zeichen,
z. B. `openssl rand -hex 32`). Alle 5–15 Minuten aufrufen, z. B. per Vercel Cron, GitHub Actions oder einem
beliebigen Scheduler:

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://coachwerk.vyronshop.de/api/jobs/run
```

Der Job führt idempotent aus: fällige Check-ins erzeugen (`generate_due_checkins`), Vertragslebenszyklus
(`process_contract_lifecycle`), zeitgesteuerte Automatisierungen einreihen (`enqueue_automation_runs`), die
Queue abarbeiten (`process_automation_runs`, Duplikatschutz, Ruhezeiten, Wiederholungen mit Backoff, max. 5 Versuche)
und den E-Mail-Ausgang über SMTP versenden. Ohne `SMTP_HOST` bleiben E-Mails im Ausgang (kein vorgetäuschter Versand).

E-Mail: beliebiger SMTP-Anbieter (Empfehlung: EU-Hosting, AV-Vertrag). Variablen `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, `MAIL_FROM`. Lokal nutzt die Entwicklung Mailpit des Supabase-Stacks (`SMTP_PORT=54325`).

Offen: Löschfristen/Aufbewahrung (Phase 30).
