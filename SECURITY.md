# Sicherheitskonzept

## Umgesetzt (Phase 1)

| Bereich | Maßnahme |
|---|---|
| Autorisierung | Serverseitig (`requireStaff`/`requirePermission`) **und** Row Level Security auf allen Tabellen |
| Mandantenisolierung | RLS + Konsistenztrigger; 26 automatisierte Tests mit zwei Testorganisationen (`tests/rls`) |
| IDOR | Zugriff auf Datensätze per ID liefert ohne Berechtigung leere Ergebnisse (getestet) |
| Mass Assignment | Zod-Schemas mit Feld-Whitelist + DB-Trigger `protect_columns` |
| Passwörter | Supabase Auth (bcrypt), Mindestlänge 10 |
| E-Mail-Verifizierung | Pflicht vor erstem Login |
| 2FA | TOTP (Authenticator-App); Login fordert AAL2, wenn Faktor registriert |
| Sitzungen | httpOnly-Cookies (@supabase/ssr), Refresh im Proxy; Logout per POST + `Clear-Site-Data` |
| Open Redirect | `safeNext()` erlaubt nur relative interne Pfade |
| Account-Enumeration | Registrierung/Reset geben keine Auskunft über existierende Adressen |
| Rate Limiting | Login, Registrierung, Reset, 2FA (In-Memory pro Instanz) + Supabase-Auth-Limits |
| XSS | React-Escaping, keine `dangerouslySetInnerHTML` außer JSON-LD (escaped), CSP mit Nonce + `strict-dynamic` |
| Header | HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP |
| SQL-Injection | Nur parametrisierte Abfragen (PostgREST/RPC); Suchbegriffe für PostgREST-Filter bereinigt |
| CSV | Formel-Injection-Schutz beim Export, Größen-/Zeilenlimit beim Import |
| Einladungen | 256-Bit-Token, nur Hash gespeichert, 7 Tage gültig, einmalig, an E-Mail gebunden |
| Caching | Geschützte Bereiche `Cache-Control: private, no-store`, `X-Robots-Tag: noindex` |
| Secrets | Nur über Umgebungsvariablen; `.env*` in `.gitignore`. `.env.test` enthält ausschließlich die öffentlich dokumentierten Supabase-Entwicklungsschlüssel |
| Super-Admin | Kein pauschaler Datenzugriff (getestet) |

## Offen / geplant

- Verteiltes Rate Limiting (Redis/Upstash o. ä.) für Mehrinstanzbetrieb
- Datei-Uploads: Typ-/Größenprüfung, Malware-Scan (Anbieter offen), EXIF-Entfernung, private Buckets
- Stripe-Webhooks: Signaturprüfung, Idempotenz, Replay-Schutz (Phase 20)
- Passkeys (Supabase-WebAuthn-Unterstützung prüfen)
- Abhängigkeitsscans in CI (`pnpm audit`, Dependabot), Sicherheits-Audit vor Livegang
- Backup-/Wiederherstellungstests (siehe DEPLOYMENT.md)

## Meldung von Sicherheitslücken

[Kontaktadresse ergänzen]
