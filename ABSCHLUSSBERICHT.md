# Abschlussbericht – Coachwerk by VYRON (Arbeitstitel „VYRON Coaching Suite“)

Stand: 10.12.2026 · Repository `vyronperformancede/coachwerk`, Branch `main` · Detailstand je Modul: `IMPLEMENTATION_STATUS.md`

Alle 36 Phasen aus §45 wurden in der vorgegebenen Reihenfolge bearbeitet. Die Anwendung läuft vollständig lokal
(Next.js + Supabase in Docker). **Sie ist noch nicht online** – ein öffentliches Deployment wartet auf deine Freigabe.
Live-Zahlungen sind gesperrt, Vialwerk wurde nicht berührt, es wurden keine kostenpflichtigen Dienste gebucht.

Umfang: 28 Datenbankmigrationen mit 113 Tabellen (RLS auf allen), 144 Seiten, Deutsch/Englisch, Dark/Light Mode, PWA.

## 1. Vollständig implementiert

- **Grundlage:** Mandantenfähigkeit mit RLS in der Datenbank, 7 Rollen plus Super-Admin, 28 granulare Rechte mit
  individuellen Abweichungen, Registrierung mit E-Mail-Bestätigung, Passwort-Reset, TOTP-2FA, Einladungen per Link,
  QR-Code und E-Mail, nur Volljährige, Onboarding mit Fortschrittsanzeige.
- **Coach-Bereich:** Dashboard (17 Kennzahlen, Zeitraumfilter, Widgets ein-/ausblendbar und sortierbar),
  CRM (Status, Tags, Gruppen, benutzerdefinierte Felder, Sammelaktionen, CSV-Import/-Export, Wiedervorlagen,
  interne vs. kundensichtbare Notizen, Übergabe an andere Coaches, Export, Löschung), Aufgaben.
- **Training:** 260 Bibliotheksübungen plus eigene Übungen, Plan-Builder (Wochen, Tage, Blöcke, Satztypen, RPE/RIR,
  Tempo, Drag-and-drop, Vorlagen, Versionierung, Freigabe ab Datum, Druckansicht), Workout-Tracker für Smartphones
  mit Pausen-Timer, Rekorden, e1RM (Epley) und Offline-Erfassung mit Synchronisierung.
- **Ernährung:** Pläne mit Makrozielen je Tagestyp, Rezepte, Einkaufsliste, Versionierung, Tracker mit
  Zielvergleich, Wasser, Barcode-Scanner, eigene Lebensmittel, Open Food Facts mit Quellenangabe.
  Nährwerte werden nie erfunden, Unbekanntes bleibt unbekannt.
- **Begleitung:** Check-ins (eigene Formulare, Zeitpläne, Erinnerungen, Feedback per Text/Audio/Video, Status,
  Rücksprache), Fortschritt (Messwerte, Ziele, gleitende Durchschnitte, Fortschrittsbilder mit Vergleichs-Slider,
  EXIF-Entfernung, eigene Einwilligung für Veröffentlichung), Gewohnheiten, Cardio/Aktivitäten, Anamnesebogen.
- **Kommunikation und Organisation:** Chat (Einzel/Gruppe/Ankündigung, Anhänge, Sprachnachrichten, Suche,
  Lesebestätigung, Textbausteine, Abwesenheit), Kalender mit Online-Buchung und ICS-Export, Lead-Pipeline mit
  öffentlichen Bewerbungsformularen und Empfehlungscodes, Pakete und Verträge mit digitaler Bestätigung, Bibliothek,
  Automatisierungen (Queue, Duplikatschutz, Ruhezeiten, Protokoll), Benachrichtigungszentrale, E-Mail und Web-Push.
- **Geld:** Stripe Billing (Tarife, Testphase, Checkout, Kundenportal, Limits in der DB, Webhooks mit
  Signatur-/Replay-/Idempotenzschutz), Coaching-Zahlungen mit manueller Dokumentation und Rechnungen
  (fortlaufende Nummern), Stripe Connect vorbereitet und gesperrt.
- **Plattform:** Super-Admin (Kennzahlen, Organisationen/Benutzer sperren, Tarife und Preise pflegen,
  Systemstatus, Feature Flags, Wartungsmodus, Ankündigungen, Audit- und Fehlerprotokoll, Datenschutzanfragen,
  Support-Tickets) ohne Zugriff auf Kundendaten. Kunden-App mit unterer Navigation, Statistiken mit CSV/Druck.
- **Website:** Startseite, Funktionen, drei Zielgruppenseiten, Preise ohne festgelegte Beträge, FAQ, Hilfe-Center,
  Kontakt, Neuerungen, Systemstatus und Rechtstexte als Entwürfe. Dazu SEO (Meta, OG, Sitemap, robots,
  strukturierte Daten) ohne erfundene Bewertungen oder Nutzerzahlen.
- **Datenschutz und Sicherheit:** versionierte Einwilligungen mit Widerruf, Export, Löschung, Aufbewahrungsfristen,
  CSP mit Nonce, sichere Header, Rate Limits, Upload-Prüfung per Magic Bytes, Sicherheitsaudit.
- **Betrieb:** Health-Check `/api/health`, Statusseite, Env-Prüfskript, CI auf GitHub (läuft grün),
  Deployment-Anleitung mit Go-live-Checkliste, Demo-Umgebung (`pnpm demo:seed`), vollständige Dokumentation.
- **KI-Assistent:** Gateway vorbereitet, aber **deaktiviert**, wie vorgegeben, solange kein datenschutzkonformer Anbieter freigegeben ist.

## 2. Getestet

Letzter Gesamtlauf am 10.12.2026, alles grün:

| Testart | Ergebnis |
|---|---|
| Datenbank/RLS (zwei und mehr Testorganisationen) | 180 / 180 |
| Unit-Tests | 77 / 77 |
| End-to-End, Chrome Desktop + Smartphone (Pixel 7) | 63 bestanden, 27 Desktop-Abläufe im Mobilprojekt bewusst übersprungen |
| Barrierefreiheit (axe-core, WCAG 2.1 A/AA) | 15 öffentliche und 17 angemeldete Seiten ohne schwerwiegende Befunde |
| TypeScript, ESLint, Production Build, `pnpm audit --prod` | fehlerfrei, keine bekannten Schwachstellen |
| GitHub-CI | grün |

Die E2E-Tests decken die Szenarien aus §42 ab. Ausnahmen stehen unten bei „Externe Zugangsdaten“ bzw. „manuell“.
Darunter: Registrierung mit Mailpit-Bestätigung, Einladung per E-Mail, Organisationsisolierung, Plan bauen und
zuweisen, Workout offline erfassen und synchronisieren, Ernährung, Check-in mit Foto und Feedback, Fortschrittsbilder,
Nachrichten, Terminbuchung, Lead-Umwandlung, Verträge, Rechnungen, Automatisierung mit E-Mail, Datenexport und
-löschung, Super-Admin mit 2FA sowie Support-Tickets.

**Nicht automatisiert, manuell offen:** Screenreader- und Tastaturprüfung, echte iOS-/Android-Geräte
(PWA-Installation, Push, Kamera-Barcode), Drag-and-drop mit der Maus, Druckansichten.

## 3. Externe Zugangsdaten erforderlich

| Was | Stand |
|---|---|
| **Stripe-Testschlüssel** | Eigene Sandbox „Coachwerk“ (getrennt von Vialwerk), End-to-End geprüft (10.12.2026): Checkout, Testzahlung, Kundenportal, Kündigung, Zahlungsausfall und Nachzahlung, Webhook-Verarbeitung mit echten Stripe-Ereignissen (Details in `STRIPE_SETUP.md`). Auch das Bezahlen auf der gehosteten Checkout-Seite ist geprüft. Offen: Webhook-Zustellung an die echte Domain. |
| Supabase-Produktionsprojekt (EU) | offen, Freigabe nötig. Free-Tarif möglich, Backups erst ab Pro (kostenpflichtig) |
| Hosting + Domain `coachwerk.vyronshop.de` | offen. Vercel Hobby ist laut Vercel nicht für kommerzielle Nutzung gedacht, Vercel Pro ist kostenpflichtig |
| SMTP-Anbieter (EU, mit AV-Vertrag) | offen. Ohne SMTP werden Einladungslinks angezeigt und E-Mails bleiben im Ausgang |
| VAPID-Schlüssel für Web-Push | kostenlos erzeugbar, beim Deployment setzen |
| Cron für `/api/jobs/run` | kostenlos über Supabase `pg_cron` (Anleitung in DEPLOYMENT.md) |
| Open Food Facts | in dieser Umgebung gesperrt, daher nicht live getestet |
| Google/Microsoft-Kalender, Zoom/Meet, Wearables, Shopify | nicht umgesetzt (OAuth-Apps und Freigaben nötig) |
| KI-Anbieter | bleibt deaktiviert bis zur Freigabe |

## 4. Rechtliche Prüfung erforderlich ⚖️

- Impressum, Datenschutzerklärung, AGB, Widerruf und Kündigung (alle als Entwurf gekennzeichnet)
- AV-Vertrag Coach ↔ Plattform und Rollenverteilung (PRIVACY.md), Datenschutz-Folgenabschätzung für Gesundheitsdaten
- Vertragsvorlagen für Coaches (als prüfungsbedürftig markiert und anpassbar)
- Rolle der Plattform, Haftung, Zahlungsflüsse, Steuern und Stripe-Zulässigkeit, vor allem Connect und eine
  Plattformgebühr. Connect bleibt bis dahin gesperrt.
- ODbL-Lizenz von Open Food Facts, Aufbewahrungsfristen für Interessenten und Chats
- Unterauftragnehmerliste (Supabase, Hosting, Stripe, SMTP, Push-Dienste der Browser)

## 5. Noch offene technische Punkte

Bewusst offen, priorisiert in ROADMAP.md:

- Virenscan für Uploads (bisher Typprüfung und Neukodierung von Bildern) und verteiltes Rate Limiting für mehrere Server
- Globale Suche über alle Module, Profilbild-Upload für Kunden, Bilder und Videos an Übungen
- Kraft- und Volumen-Diagramme im Fortschritt, Meal-Prep-Planer, Mahlzeitenfotos, Offline-Erfassung für Ernährung
- Serverseitig erzeugte PDF-Dateien (heute Druckansicht → „Als PDF speichern“), E-Rechnung, Mahnwesen,
  automatische wiederkehrende Forderungen, Stripe Tax
- Funktionssperren für Zusatzmodule auch in jeder Server Action (heute Seiten- und Datenbankebene)
- Prozess für befristete Super-Admin-Ausnahmezugriffe (Zugriff bleibt gesperrt), Dateianhänge an Support-Tickets,
  geführte Produkttouren, Passkeys, englische URLs mit hreflang
- Externe Fehlerüberwachung (z. B. Sentry, kostenpflichtig) und externer Penetrationstest (kostenpflichtig)
- Native Apps sowie Apple Health/Health Connect, Garmin, Fitbit, Strava, Shopify und eine Vialwerk-Verknüpfung
- Vialwerk-Abgleich: Vialwerk war aus dieser Umgebung nicht zugänglich, Design und Architektur wurden daher nur nach der Vorgabe umgesetzt

## 6. Deployment-Voraussetzungen

Schritt für Schritt in `DEPLOYMENT.md`. Kurz:

1. Deine Freigabe für die Online-Umgebung (Supabase-Projekt EU, Hosting, DNS) und die Wahl des SMTP-Anbieters
2. `supabase db push`, Auth-URLs/SMTP/2FA in Supabase, ersten Super-Admin eintragen
3. Umgebungsvariablen setzen und mit `scripts/check-env.mjs --production` prüfen
4. Cron für `/api/jobs/run` und Uptime-Monitor auf `/api/health` einrichten
5. Stripe-Webhooks (Testmodus) anlegen und den Testdurchlauf gegen Stripe machen
6. Preise freigeben und im Super-Admin pflegen, finales Branding einsetzen
7. Rechtliche Prüfung abschließen. Erst danach Live-Schlüssel (`BILLING_ALLOW_LIVE`) und ggf. Connect freischalten

**Abnahmestatus nach §47:** Die implementierbaren Kernmodule funktionieren und sind getestet, der Production Build
läuft und die Dokumentation ist vollständig. **Zwei Bedingungen sind noch nicht erfüllt:** die
vollständige Stripe-Testzahlung bis zur Webhook-Zustellung (in der eigenen Sandbox sind Checkout-Sitzung,
Testzahlung, Portal und Webhook-Verarbeitung End-to-End geprüft; inkl. Bezahlen auf der gehosteten Checkout-Seite; es fehlt
eine öffentliche URL) und der Betrieb auf der
Zieldomain (wartet auf Freigabe).
