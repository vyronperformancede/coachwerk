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

### 4. Kundenportal

Im Dashboard (Testmodus) unter *Settings → Billing → Customer portal* aktivieren: Zahlungsmethode, Rechnungsadresse,
Rechnungen, Kündigung (zum Periodenende), Tarifwechsel zwischen den angelegten Preisen.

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

Der Webhook-Handler ist mit **lokal signierten, synthetischen Events** getestet (`tests/rls/stripe-webhook.test.ts`).
Ein Durchlauf gegen Stripe selbst (Testmodus) steht aus: Dafür werden Testschlüssel und die Freigabe der Domain
`api.stripe.com` in der Netzwerkkonfiguration der Entwicklungsumgebung benötigt.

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
