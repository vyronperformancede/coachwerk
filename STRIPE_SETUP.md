# Stripe – Einrichtung (ausschließlich Testmodus)

> Live-Zahlungen sind **nicht** freigegeben. Der Code akzeptiert nur `sk_test_…`/`rk_test_…`-Schlüssel;
> Live-Schlüssel werden ignoriert, solange `BILLING_ALLOW_LIVE` nicht `true` ist (wird erst nach rechtlicher,
> steuerlicher und Stripe-Prüfung und ausdrücklicher Freigabe gesetzt). Live-Events werden vom Webhook abgelehnt.

## Ebene A – Coach zahlt an die Plattform (Phase 20, umgesetzt)

### 1. Umgebungsvariablen (nur serverseitig / Hosting-Umgebung, nie im Repository)

| Variable | Wert |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_…` (oder eingeschränkter Schlüssel `rk_test_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_test_…` (derzeit nicht benötigt, Checkout läuft über Stripe-gehostete Seite) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` des Webhook-Endpunkts |
| `STRIPE_PORTAL_CONFIGURATION_ID` | `bpc_…` der Coachwerk-Kundenportal-Konfiguration (sonst gilt die Standardkonfiguration des Kontos) |
| `NEXT_PUBLIC_SITE_URL` | z. B. `https://coachwerk.vyronshop.de` (Rücksprung-URLs) |

Ohne Schlüssel zeigt die Abo-Seite einen Hinweis; Checkout und Portal sind deaktiviert (keine vorgetäuschte Integration).

### 2. Produkte und Preise im Stripe-Dashboard (Testmodus)

Je Tarif ein Produkt mit monatlichem und jährlichem wiederkehrendem Preis anlegen. **Beträge erst nach Freigabe
durch den Betreiber.** Danach im Super-Admin-Bereich (`/admin/tarife`) je Tarif Betrag und Stripe-Preis-ID
(`price_…`) eintragen. Ein Tarif ist nur buchbar, wenn beides gesetzt ist. Limits, Namen und Funktionen werden
ebenfalls dort gepflegt; Änderungen werden im Audit-Log protokolliert.

### 3. Webhook

Endpunkt: `https://<domain>/api/stripe/webhook`. Ereignisse:

- `checkout.session.completed`
- `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`
- `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`

Verarbeitung: Signaturprüfung (5 min Toleranz gegen Replay), max. 512 KB, Idempotenz über `stripe_events`,
veraltete Events (Reihenfolge nicht garantiert) werden über den Event-Zeitstempel ignoriert. Fehler → HTTP 500,
Stripe stellt erneut zu. Lokal: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

Den Endpunkt mit der API-Version des SDK anlegen (`stripe@23.3.0` → `2026-11-18.endive`), damit die Payloads zum
Code passen.

### 4. Kundenportal

Eine **eigene** Portal-Konfiguration für Coachwerk anlegen (Zahlungsmethode, Rechnungsadresse, Rechnungen,
Kündigung zum Periodenende, Titel „… Abo verwalten“, Links auf Coachwerk-Datenschutz/AGB) und deren ID als
`STRIPE_PORTAL_CONFIGURATION_ID` setzen. Ohne diese Angabe nutzt Stripe die Standardkonfiguration des Kontos.

### Eigene Sandbox „Coachwerk“

Seit 10.12.2026 nutzt Coachwerk eine **eigene, leere Stripe-Sandbox „Coachwerk“** (ohne Kopie eines Live-Kontos).
Vialwerk (Sandbox „VYRON Performance Sandbox“) ist davon vollständig getrennt; dort angelegte Coachwerk-Testobjekte
sind deaktiviert. In der Coachwerk-Sandbox angelegt:

| Objekt | ID | Hinweis |
|---|---|---|
| Produkt „Coachwerk TEST Starter“ | `prod_Vme90eQZVBO10E` | nur Test |
| Preis monatlich | `price_1Ul4rdBftWMj7BAIOjBL1umn` | **Platzhalter 1 €, kein Endpreis** |
| Preis jährlich | `price_1Ul4rdBftWMj7BAISW69VDrl` | **Platzhalter 10 €, kein Endpreis** |
| Kundenportal „Coachwerk (Test)“ | `bpc_1Ul4rmBftWMj7BAI5q0p5itC` | Zahlungsmethode, Rechnungen, Name/E-Mail/Adresse/USt-ID, Kündigung zum Periodenende mit Grund; Links auf `/datenschutz` und `/agb` |
| Webhook-Endpunkt | `we_1Ul4rmBftWMj7BAIb8zrXp4f` | `https://coachwerk.vyronshop.de/api/stripe/webhook`, API-Version `2026-11-18.endive`, alle Ereignisse aus Abschnitt 3. **Deaktiviert**, bis die App unter der Domain läuft (sonst laufen Zustellungen ins Leere); beim Go-live im Dashboard aktivieren und das Signing-Secret als `STRIPE_WEBHOOK_SECRET` setzen |

### 5. Ablauf in der App

- Neue Organisation → 14 Tage Testphase im Tarif „Business“ (konfigurierbar über `system_settings` `billing.trial`).
- `/app/einstellungen/abo` (Recht `billing.manage`, standardmäßig nur Inhaber): Status, Nutzung, Tarife,
  Checkout, Portal, Rechnungen.
- Zahlungsausfall (`past_due`): Kulanzzeit `billing.grace_days` (Standard 7 Tage), danach gesperrt.
- Gesperrt/abgelaufen: Daten bleiben erhalten; neue Kunden/Teammitglieder/Uploads und Zusatzmodule sind gesperrt.
- Limits werden in der Datenbank erzwungen (Trigger), nicht nur in der Oberfläche.

### Datenschutz

An Stripe gehen nur Organisationsname/-rechtsname, E-Mail des Inhabers und als Metadaten ausschließlich die
Organisations-ID. Keine Gesundheits-, Trainings-, Körper- oder Ernährungsdaten.

### Teststand

Stand 10.12.2026, eigene Sandbox „Coachwerk“, lokale App (`pnpm build && pnpm start`) mit lokalem Supabase-Stack.
Webhooks: Da die Entwicklungsumgebung keine öffentliche URL hat, wurden die **echten Stripe-Ereignisse** über die
API abgeholt, mit dem Signing-Secret des Endpunkts signiert (wie Stripe es tut) und an `/api/stripe/webhook`
gesendet. Alle Ereignisse hatten die API-Version `2026-11-18.endive`.

| Ablauf | Ergebnis |
|---|---|
| Checkout aus der App („Tarif wählen“, Starter monatlich) | ✅ Sitzung im Abo-Modus, Coachwerk-Kunde nur mit `organization_id`, `client_reference_id`, 1,00 €, Sprache de, Rücksprung-URLs |
| Erneuter Checkout | ✅ ältere offene Sitzung wird beendet (`expired`), bestehender Stripe-Kunde wiederverwendet |
| Testzahlung (Testkarte Visa) per API-Abo | ✅ `invoice.finalized`, `invoice.paid`, `customer.subscription.created` → Abo „Aktiv“, Starter, monatlich, Periodenende; Rechnung „Bezahlt“ mit Nummer und Link |
| Bei aktivem Abo | ✅ „Tarif wählen“ ausgeblendet, Portal-Button aktiv |
| Kundenportal aus der App | ✅ Sitzung mit eigener Portal-Konfiguration, Weiterleitung auf `billing.stripe.com` |
| Kündigung zum Periodenende / Rücknahme | ✅ `customer.subscription.updated` → „Endet am …“ bzw. wieder „Verlängert sich“ |
| Tarifwechsel auf jährlich mit abgelehnter Karte | ✅ `invoice.payment_failed`, Abo „Zahlung offen“ (`past_due`), Banner „Die letzte Zahlung ist fehlgeschlagen“ |
| Offene Rechnung mit gültiger Karte bezahlt | ✅ `invoice.paid`, Abo wieder „Aktiv“, jährlich |
| Sofortige Kündigung | ✅ `customer.subscription.deleted` → „Gekündigt“; danach ist ein neuer Checkout möglich |
| **Bezahlen auf der gehosteten Checkout-Seite** (Betreiber, Testkarte 4242) | ✅ echtes `checkout.session.completed`, `customer.subscription.created`, `invoice.paid` → Demo-Organisation „Aktiv“, Starter monatlich, „Verlängert sich am …“ |
| Neuer Checkout, bevor der Webhook ein gerade bezahltes Abo gemeldet hat | ❌ zunächst möglich (Doppel-Abo-Risiko) → behoben: vor dem Checkout wird zusätzlich bei Stripe nach laufenden Abos des Kunden gesucht; erneut geprüft ✅ |
| Fremder Stripe-Kunde ohne Coachwerk-Bezug | ✅ alle Ereignisse `ignored` |
| Wiederholte Zustellung | ✅ `duplicate` |
| Falsches Secret, Zeitstempel älter als 5 min, fehlende Signatur | ✅ HTTP 400 |

**Nicht geprüft:** die Zustellung durch Stripe an die echte Domain (Endpunkt bis zum Go-live deaktiviert). Connect (Ebene B) bleibt gesperrt.

## Ebene B – Kunde zahlt an den Coach (Phase 21, vorbereitet, nicht freigeschaltet)

- Ohne Stripe funktioniert die **manuelle Zahlungsdokumentation** inkl. Rechnungen sofort.
- Stripe Connect: Jedes Coaching-Unternehmen verbindet sein **eigenes** Stripe-Konto (eigenes Dashboard,
  Coach trägt Stripe-Gebühren und Verluste). Zahlungen laufen als **Direct Charges** auf diesem Konto; das
  Coachwerk-Plattformkonto sammelt keine Kundengelder ein. Optionale Plattformgebühr über
  `system_settings` `payments.platform_fee_bps` (Standard 0 = keine Gebühr).
- Zusätzlich erforderlich: `STRIPE_CONNECT_ENABLED=true` und `STRIPE_CONNECT_WEBHOOK_SECRET` (eigener Endpunkt
  `https://<domain>/api/stripe/connect-webhook`, Typ „Connected accounts“). Ereignisse: `account.updated`,
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
  `checkout.session.expired`, `charge.refunded`.
- Sicherheit: Eine Zahlung wird nur bestätigt, wenn das sendende Konto zur Organisation der Forderung gehört und der
  Betrag übereinstimmt. An Stripe gehen nur Betrag, Währung, „Coaching“ bzw. Rechnungsnummer und die Forderungs-ID.
- ⚖️ Vor Aktivierung prüfen: rechtliche Rolle der Plattform, Haftung, Zahlungsflüsse, steuerliche Behandlung,
  Stripe-Zulässigkeit (Connect-Plattformvereinbarung), Plattformgebühr.
- Teststand: Connect-Webhook mit lokal signierten Events geprüft (`tests/rls/stripe-connect-webhook.test.ts`);
  Onboarding, Zahlungslink und Erstattung über Stripe sind ohne Testschlüssel nicht geprüft.
