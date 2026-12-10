# Sicherheitskonzept

## Umgesetzt

| Bereich | Maßnahme |
|---|---|
| Autorisierung | Serverseitig (`requireStaff`/`requirePermission`) **und** Row Level Security auf allen Tabellen |
| Mandantenisolierung | RLS + Konsistenztrigger; 26 automatisierte Tests mit zwei Testorganisationen (`tests/rls`) |
| IDOR | Zugriff auf Datensätze per ID liefert ohne Berechtigung leere Ergebnisse (getestet) |
| Mass Assignment | Zod-Schemas mit Feld-Whitelist + DB-Trigger `protect_columns` |
| Passwörter | Supabase Auth (bcrypt), Mindestlänge 10 |
| E-Mail-Verifizierung | Pflicht vor erstem Login |
| 2FA | TOTP (Authenticator-App); Login fordert AAL2, wenn Faktor registriert |
| Sitzungen | Cookies über @supabase/ssr (SameSite=Lax, in Produktion Secure), Refresh im Proxy; Logout per POST + `Clear-Site-Data`. Die Sitzungs-Cookies sind **nicht** httpOnly, weil der Browser-Client (Realtime, 2FA-Einrichtung) die Sitzung liest – der XSS-Schutz (CSP mit Nonce, kein HTML-Rendering von Nutzerinhalten) ist daher zentral |
| Open Redirect | `safeNext()` erlaubt nur relative interne Pfade; Backslashes, Steuerzeichen (z. B. `/\t/evil` → `//evil`) und Fremd-Origins werden abgelehnt (getestet) |
| Account-Enumeration | Registrierung/Reset geben keine Auskunft über existierende Adressen |
| Rate Limiting | Login (30/min je IP, 10 Fehlversuche/15 min je Konto), Registrierung, Reset, 2FA (In-Memory pro Instanz) + Supabase-Auth-Limits |
| XSS | React-Escaping, keine `dangerouslySetInnerHTML` außer JSON-LD (escaped), CSP mit Nonce + `strict-dynamic` |
| Header | HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP |
| SQL-Injection | Nur parametrisierte Abfragen (PostgREST/RPC); Suchbegriffe für PostgREST-Filter bereinigt |
| CSV | Formel-Injection-Schutz beim Export, Größen-/Zeilenlimit beim Import |
| Einladungen | 256-Bit-Token, nur Hash gespeichert, 7 Tage gültig, einmalig, an E-Mail gebunden |
| Caching | Geschützte Bereiche `Cache-Control: private, no-store`, `X-Robots-Tag: noindex` |
| Secrets | Nur über Umgebungsvariablen; `.env*` in `.gitignore`. `.env.test` enthält ausschließlich die öffentlich dokumentierten Supabase-Entwicklungsschlüssel |
| Super-Admin | Kein pauschaler Datenzugriff (getestet) |
| Datei-Uploads | Route `/api/files/upload`: Same-Origin-Prüfung (CSRF), Rate Limit 30/min, Rollen-/Zweck-Whitelist, Typ per Magic Bytes (Content-Type/Endung werden ignoriert), Größenlimits je Typ, Bilder via sharp neu kodiert (entfernt EXIF und eingebettete Inhalte, Pixel-Limit gegen Dekompressionsbomben), privater Bucket mit MIME-Whitelist, Storage-Policies über Metadaten (getestet) |
| Nachrichten | Senden nur über Server-Action mit Zod-Validierung und Rate Limit (60/min je Nutzer) **und** RLS (`can_post_message`); Trigger prüft Antwort-Ziel (gleiche Unterhaltung), Anhang (eigener, fertiger Upload dieser Unterhaltung, Typ passend, einmalig) und Verknüpfung (Lesezugriff des Absenders); keine UPDATE/DELETE-Rechte für API-Rollen, Bearbeiten/Löschen per RPC; Moderationslöschung im Audit-Log (ohne Inhalt); Realtime-Abos unterliegen RLS (getestet) |
| Terminbuchung | Kunden buchen nur über RPC: Gastgeber muss zugewiesener Coach mit Kalenderrecht sein, Startzeit muss einem freien Rasterplatz entsprechen, Fristen werden in der DB geprüft; Exclusion-Constraint verhindert Doppelbuchungen auch bei gleichzeitigen Anfragen; Rate Limit für Slot-Abfragen und Buchungen |
| Öffentliche Bewerbung | Kein direkter Tabellenzugriff für `anon`; Einreichung nur per RPC mit Validierung (Pflichtfragen, Typen, Auswahl, Länge), Einwilligung und Volljährigkeit; Honeypot, Rate Limit je IP (App) und Drosselung je E-Mail/Organisation in der DB (RPC ist mit dem anon-Schlüssel direkt erreichbar); Buchungs-Token 192 Bit, nur Hash gespeichert, 7 Tage gültig, nach Buchung entwertet, nur im Seitenzustand (nicht in der URL); Bewerbungsseiten `noindex` (getestet) |
| Verträge | Inhalte nach Versand unveränderlich (Trigger), Statuswechsel nur über RPCs mit Rechteprüfung; Bestätigung nur durch den Kunden selbst und nur für den Text mit passender SHA-256-Prüfsumme; Ereignisse im Vertragsprotokoll und Audit-Log (ohne Inhalte) (getestet) |
| Abo/Stripe | Nur Testschlüssel akzeptiert (Live gesperrt ohne `BILLING_ALLOW_LIVE`), Live-Events abgelehnt; Webhook mit Signaturprüfung (5 min Toleranz), Größenlimit, Idempotenz (`stripe_events`), Reihenfolge-Schutz; Checkout/Portal nur mit `billing.manage`, Rate Limit, Idempotency-Keys; Stripe-Metadaten nur Organisations-ID; Tariflimits in der DB erzwungen (getestet) |
| Coaching-Zahlungen | Status nur per RPC/Webhook, Rechnungsinhalte und Nummernkreis unveränderlich, Kunden sehen nur eigene Zahlungen; Connect-Webhook mit eigenem Secret, Signaturprüfung, Idempotenz und Prüfung, dass das sendende Konto zur Organisation gehört und der Betrag stimmt; Connect nur mit Testschlüssel und `STRIPE_CONNECT_ENABLED` (getestet) |
| Hintergrundjobs/Automatisierungen | Cron-Endpunkt nur mit Secret (≥ 32 Zeichen, zeitkonstanter Vergleich); Queue-/Versandfunktionen nur für Service-Role; Benachrichtigungen ohne sensible Inhalte, E-Mail-Betreff generisch, keine Adressen/Inhalte in Logs (getestet) |
| Statistiken | Berichte nur per RPC mit Rechteprüfung (`reports.view` + Tariffunktion bzw. `progress.view`/eigener Kunde); Aggregation nur über sichtbare Kunden, Umsatz nur mit `payments.view`, Teamzahlen nur mit `clients.view_all`; CSV mit Schutz gegen Formel-Injection (getestet) |
| Bibliothek | Schreiben nur mit `library.manage` (RLS), Kunden sehen nur veröffentlichte, freigegebene und an sie gerichtete Einträge; Dateien nur über RLS + Signed URL, Kunden nur die aktuelle Datei; Artikel werden als reiner Text gerendert (kein HTML), Links nur https ohne Zugangsdaten mit `noopener noreferrer`; keine eingebetteten Fremd-Player (keine Drittanbieter-Cookies) (getestet) |
| Super-Admin-Bereich | Nur Plattform-Admins mit abgeschlossener 2FA (aal2) – in App **und** Datenbank (`private.is_super_admin` prüft den `aal`-Claim); Admin-RPCs liefern nur Zählwerte, keine Kundendaten; Sperren von Organisationen/Benutzern nur mit Begründung, im Audit-Log; Änderungen an Systemeinstellungen, Feature Flags und Sonderregelungen per Trigger im Audit-Log; gesperrte Konten: Supabase-Auth-Sperre + Abmeldung beim nächsten Aufruf; Fehlerprotokoll ohne Fehlermeldungen, Parameter oder Nutzerdaten; Wartungsmodus sperrt App- und Kundenbereich (getestet) |
| PWA/Push | Service Worker cached nur Build-Dateien, Icons und `/offline` (keine HTML-Seiten/APIs); Push-Abos nur per RPC für das eigene Konto (Endpunkt-Übernahme bei Kontowechsel im selben Browser), max. 10 je Konto, nur https-Endpunkte; Warteschlange und Versand nur für service_role; Push-Inhalt nur Kategorie-Text und relativer Link; VAPID-Privatschlüssel nur serverseitig (getestet) |
| Kontaktformular | Kein Tabellenzugriff für anon; Einreichung nur per RPC mit Validierung und Einwilligung, Drosselung je E-Mail (3/h) und global (30/min) in der DB, zusätzlich Honeypot und Rate Limit je IP in der App; nur Super-Admins lesen und ändern den Status (Inhalte unveränderlich) (getestet) |
| Datei-Abruf | `/api/files/[id]`: RLS-Prüfung, 120-s-Signed-URL, `no-store` |
| Einladungs-E-Mails | Versand nur nach Rechteprüfung; Betreff ohne persönliche Inhalte; der Link (gültiges Token) wird nach erfolgreichem Versand aus dem E-Mail-Ausgang entfernt; ohne SMTP wird nichts eingereiht (getestet) |
| Monitoring | `/api/health` und `/status` geben nur ok/degraded/down je Komponente aus – keine Hosts, Versionen oder Fehlermeldungen |
| Konfiguration | `pnpm env:check` verhindert typische Fehlkonfigurationen (Live-Stripe ohne Freigabe, Geheimnisse mit `NEXT_PUBLIC_`, zu kurzes Cron-Secret, http in Produktion) und gibt keine Werte aus (getestet) |

## Rollen und Berechtigungen

Durchsetzung dreifach: Navigation zeigt nur erlaubte Module, Server Actions prüfen `requirePermission`, und RLS-Policies
prüfen dieselben Rechte über `private.has_permission(org, key)` in der Datenbank. Inhaber (`owner`) haben implizit alle
Rechte. Abweichungen je Person über `member_permission_overrides` (Team-Seite, Recht `team.manage`).

| Recht | Bedeutung | Standard für |
|---|---|---|
| `clients.view_all` / `clients.view_assigned` | alle bzw. nur zugewiesene Kunden sehen | Inhaber / Coach, Assistenz, Ernährungscoach |
| `clients.manage`, `clients.delete`, `clients.export`, `clients.reassign` | Kunden anlegen/bearbeiten, löschen, exportieren, übergeben | Inhaber; Coach: manage, export |
| `clients.notes_internal` | interne Coach-Notizen | Coach, Assistenz, Ernährungscoach |
| `training.manage`, `exercises.manage` | Trainingspläne, eigene Übungen | Coach (Assistenz: training) |
| `nutrition.manage` | Ernährungspläne | Coach, Ernährungscoach |
| `checkins.manage`, `progress.view` | Check-ins bearbeiten, Fortschritt sehen | Coach, Assistenz, Ernährungscoach |
| `messages.use` | Nachrichten | alle Teamrollen |
| `calendar.manage` | Kalender und Termine | Coach, Assistenz |
| `leads.manage`, `contracts.manage` | Interessenten, Pakete/Verträge | Coach |
| `payments.view`, `payments.manage` | Coaching-Zahlungen sehen bzw. verwalten inkl. Erstattungen | Coach: view |
| `automations.manage`, `library.manage`, `reports.view`, `ai.use` | Automatisierungen, Bibliothek, Statistiken, KI | Coach |
| `team.view`, `team.manage` | Team sehen bzw. verwalten | alle Teamrollen / Inhaber |
| `organization.manage`, `billing.manage`, `privacy.manage`, `audit.view` | Organisation/Branding, Plattform-Abo, Datenschutzanfragen, Audit-Log | Inhaber |

`staff` startet nur mit `messages.use` und `team.view` und erhält weitere Rechte individuell. Kunden (`client`) haben
keine Teamrechte; ihr Zugriff ist in RLS auf den eigenen Datensatz und freigegebene Inhalte beschränkt. Plattform-Admins
(`platform_admins`) benötigen 2FA und sehen keine Kundendaten.

## Sicherheitsprüfung (Phase 31, 2026-12-10)

Geprüft (Code-Review + automatisierte Tests), Ergebnis und Maßnahmen:

| Prüfpunkt | Ergebnis |
|---|---|
| RLS-Abdeckung | Alle Tabellen im Schema `public` haben RLS aktiv (Abfrage `pg_class.relrowsecurity`). anon liest keine Mandanten-/Personendaten (Test `tests/rls/security.test.ts`) |
| SECURITY-DEFINER-Funktionen | Alle mit festem `search_path`. Vier interne Check-in-RPCs waren für `anon` ausführbar (prüften Rechte intern) → Ausführungsrecht für anon entzogen; neue Funktionen sind per Default-Privileges nicht mehr für anon ausführbar (öffentliche RPCs brauchen ein explizites GRANT) |
| Client-IP für Rate Limits | Vorher wurde der erste `x-forwarded-for`-Eintrag genutzt (vom Client fälschbar → Umgehung von IP-Limits). Jetzt der Eintrag, den der eigene Proxy anhängt (`TRUSTED_PROXY_HOPS`, Standard 1 = Vercel); ungültige Werte → `unknown` (getestet) |
| Open Redirect | Härtung von `safeNext()` (siehe oben) |
| IDOR | Route-Handler und Server Actions mit Service-Role-Client geprüft: Rechteprüfung jeweils vorher, Datensätze auf die aktive Organisation eingeschränkt. Korrektur: Zahlungslink lädt die Forderung jetzt zusätzlich nur aus der aktiven Organisation |
| Abhängigkeiten | `pnpm audit --prod`: keine bekannten Schwachstellen (Stand 2026-12-10) |
| Header | CSP (Nonce, strict-dynamic, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`), HSTS, nosniff, X-Frame-Options, Referrer-/Permissions-Policy, COOP auf allen Antworten geprüft |
| Secrets | Keine Schlüssel im Repository (Suche nach Stripe-/JWT-Mustern); `.env.test` nur mit öffentlichen lokalen Entwicklungsschlüsseln |
| Account-Enumeration | Registrierung und Passwort-Reset antworten unabhängig von der Existenz der Adresse gleich |

## Offen / geplant

- Verteiltes Rate Limiting (Redis/Upstash o. ä.) für Mehrinstanzbetrieb
- Malware-Scan für Uploads (z. B. ClamAV als eigener Dienst; Anbieter/Betrieb offen). PDFs, Audio und Video werden bis dahin nur per Typ/Größe geprüft
- Ausnahmezugriffe von Super-Admins auf Kundendaten: Antrags-/Freigabeprozess fehlt, Zugriff bleibt bis dahin gesperrt
- Bei anderem Hosting als Vercel `TRUSTED_PROXY_HOPS` passend zur Proxy-Kette setzen
- Externer Penetrationstest vor Livegang (empfohlen, kostenpflichtig – nicht gebucht)
- Passkeys (Supabase-WebAuthn-Unterstützung prüfen)
- Dependabot o. ä. für Update-Hinweise (`pnpm audit --prod --audit-level high` läuft bereits in CI)
- Backup-/Wiederherstellungstests (siehe DEPLOYMENT.md)

## Meldung von Sicherheitslücken

[Kontaktadresse ergänzen]
