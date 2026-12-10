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
5. Umgebungsvariablen setzen (Service-Role-Key nur serverseitig).
6. DNS `coachwerk.vyronshop.de` → Hosting, TLS erzwingen.

## Backup und Wiederherstellung

- Supabase: tägliche Backups (Pro-Plan, kostenpflichtig – Freigabe nötig), optional Point-in-Time-Recovery.
- Zusätzlich: nächtlicher `pg_dump` in verschlüsselten EU-Object-Storage (Job folgt mit Hintergrundjobs).
- Wiederherstellungstest: vierteljährlich Dump in Staging einspielen und RLS-Tests dagegen laufen lassen.

## Hintergrundjobs

Geplant: geschützter Cron-Endpunkt (`CRON_SECRET`) bzw. Supabase `pg_cron` für Erinnerungen, Automatisierungen,
Löschfristen. Noch nicht implementiert.
