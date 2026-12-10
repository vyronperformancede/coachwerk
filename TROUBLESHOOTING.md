# Fehlerbehebung

## Entwicklung

| Symptom | Ursache / Lösung |
|---|---|
| `supabase start` schlägt fehl, Docker nicht erreichbar | Docker-Daemon starten (`sudo dockerd` bzw. Docker Desktop), dann `npx supabase start` |
| Login liefert „Zu viele Versuche“ | Login-Limit 30/min je IP und 10 Fehlversuche/15 min je Konto (In-Memory). Server neu starten oder warten |
| E2E-Lauf scheitert bei der Registrierung | In-Memory-Limits der Registrierung: vor jedem vollständigen Lauf `pnpm start` neu starten |
| Bestätigungs-/Einladungs-E-Mail fehlt | Lokal in Mailpit (http://127.0.0.1:54324). `SMTP_HOST`/`SMTP_PORT=54325` in `.env.local` prüfen |
| TypeScript meldet unbekannte Spalten | Nach Migrationen `pnpm db:reset && pnpm db:types` |
| Neue Route: Typfehler bei `PageProps` | `pnpm typecheck` ausführen (führt `next typegen` aus) |
| Laufzeitfehler „client reference“ in Server Component | Konstanten nicht aus `"use client"`-Dateien importieren, sondern nach `src/lib` verschieben |
| RLS-Insert schlägt mit „new row violates row-level security“ fehl | Häufig `INSERT … RETURNING`, obwohl die SELECT-Policy die Zeile noch nicht erlaubt: ID vorab erzeugen, ohne `select()` einfügen |
| Geschützte Spalte lässt sich trotzdem ändern | `protect_columns`-Trigger fehlt; `revoke update(col)` wirkt bei Tabellen-Grant nicht |
| Neue Datenbankfunktion für anon „permission denied“ | Gewollt (Default-Privileges). Öffentliche RPCs explizit `grant execute … to anon` |
| Sammel-Insert setzt Felder auf NULL | PostgREST nutzt die Schlüssel aller Zeilen: in jeder Zeile alle Spalten angeben |

## Betrieb

| Symptom | Ursache / Lösung |
|---|---|
| `/api/health` meldet `down` | Datenbank oder Supabase-Auth nicht erreichbar bzw. Schlüssel falsch – Supabase-Status und `NEXT_PUBLIC_SUPABASE_*` prüfen |
| Check-in-Erinnerungen/E-Mails kommen nicht | Cron für `/api/jobs/run` läuft nicht oder `CRON_SECRET` falsch (401). Im Super-Admin unter System „letzter Systemjob“ prüfen; ohne `SMTP_HOST` bleiben E-Mails im Ausgang |
| Push kommt nicht an | `VAPID_*` fehlen oder Browser-Berechtigung verweigert; iOS nur als installierte PWA (ab iOS 16.4) |
| Abo-Seite: Checkout deaktiviert | `STRIPE_SECRET_KEY` fehlt, ist ein Live-Schlüssel ohne Freigabe, oder der Tarif hat keinen Preis/keine Stripe-Preis-ID |
| Stripe-Webhook 400 | Signatur ungültig: `STRIPE_WEBHOOK_SECRET` gehört nicht zu diesem Endpunkt, oder Live-Event an Testumgebung |
| Rate Limits greifen für alle Nutzer gleichzeitig | Proxy-Kette falsch: `TRUSTED_PROXY_HOPS` an die Zahl eigener Proxys anpassen (Vercel: 1) |
| Super-Admin wird auf `/sicherheit` umgeleitet | 2FA noch nicht eingerichtet oder Anmeldung ohne zweiten Faktor; dort einrichten bzw. neu anmelden |
| Kunde kann nicht gelöscht werden | Es existieren ausgestellte Rechnungen (Aufbewahrungspflicht §147 AO) – archivieren statt löschen |
| Wartungsmodus versehentlich aktiv | Super-Admin → System → Wartungsmodus aus |
| Prüfen einer Umgebung | `node --env-file=<datei> scripts/check-env.mjs --production` |
