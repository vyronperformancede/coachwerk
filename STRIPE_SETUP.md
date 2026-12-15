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

**Freigegebene Standardpreise (Tarifauftrag vom 11.12.2026, Vorschau und Testmodus):**

| Tarif | Monat | Jahr (= 10 Monatsraten) | Kundenplätze | Teamzugänge inkl. Inhaber | Speicher |
|---|---:|---:|---:|---:|---:|
| Starter | 19,99 € (`1999`) | 199,90 € (`19990`) | 5 | 1 | 2 GB |
| Professional | 49,99 € (`4999`) | 499,90 € (`49990`) | 25 | 2 | 10 GB |
| Business | 129,99 € (`12999`) | 1.299,90 € (`129990`) | 100 | 10 | 50 GB |
| Enterprise | Auf Anfrage | Auf Anfrage | Individuell | Individuell | Individuell |

Die Beträge stehen an **einer** Stelle: `public.plan_prices` (gesetzt durch Migration `20261211001800_standard_prices.sql`,
danach im Super-Admin-Bereich `/admin/tarife` pflegbar). Preisseite, Abo-Seite, Super-Admin und Checkout lesen von dort.

Stripe-Preise ordnet `pnpm billing:stripe-sync` zu (nur Testschlüssel): je Tarif ein Produkt „A-I-1 <Tarif>“
(Metadaten `app=coachwerk`, `plan_key`), je Betrag und Intervall ein wiederkehrender EUR-Preis mit `lookup_key`
`coachwerk_<tarif>_<intervall>_eur_<cent>`. Vorhandene passende Objekte werden wiederverwendet; ein zweiter Lauf ändert nichts.
`pnpm billing:stripe-sync --check` prüft nur. Ändert sich ein Betrag, wird ein neuer Stripe-Preis angelegt; die alte
Preis-ID bleibt als inaktiver Bestandspreis (`plan_price_variants`, `legacy`) für Webhooks bestehender Testabos auflösbar.

Vor jedem Checkout und auf der Abo-Seite wird der Stripe-Preis live geprüft (aktiv, wiederkehrend, Intervall, Anzahl 1,
EUR, Betrag, Testmodus). Eine fehlende oder abweichende Preis-ID sperrt nur die betroffene Kombination. `/admin/tarife`
zeigt diesen Abgleich je Tarif und Intervall.

**Veröffentlichung:** Im Produktivbetrieb (`VERCEL_ENV=production`) erscheinen Preise auf `/preise` und in der
Abo-Verwaltung erst, wenn der Super-Admin unter `/admin/tarife` „Preise im Produktivbetrieb veröffentlichen“ setzt
(`system_settings` `billing.prices_published`, Standard aus). Vorschau-Deployments und lokale Umgebungen zeigen sie immer.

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
| Produkt „A-I-1 Starter“ (vorher „Coachwerk TEST Starter“) | `prod_Vme90eQZVBO10E` | nur Test |
| Starter monatlich / jährlich | `price_1UlH7vBftWMj7BAIyh6igSvg` / `price_1UlH7vBftWMj7BAI3eUghwVG` | 19,99 € / 199,90 € |
| Professional monatlich / jährlich | `price_1UlH7wBftWMj7BAIVafB7aKE` / `price_1UlH7wBftWMj7BAIw2nc9UNb` | 49,99 € / 499,90 € |
| Business monatlich / jährlich | `price_1UlH7xBftWMj7BAIGY1Ioy3z` / `price_1UlH7xBftWMj7BAIG7zqYgW7` | 129,99 € / 1.299,90 € |
| Historischer Starter-Preis monatlich | `price_1Ul4rdBftWMj7BAIOjBL1umn` | 1 € – nur für ältere Testabos (Bestandspreis), nicht buchbar |
| Historischer Starter-Preis jährlich | `price_1Ul4rdBftWMj7BAISW69VDrl` | 10 € – nur für ältere Testabos (Bestandspreis), nicht buchbar |
| Kundenportal „Coachwerk (Test)“ | `bpc_1Ul4rmBftWMj7BAI5q0p5itC` | Zahlungsmethode, Rechnungen, Name/E-Mail/Adresse/USt-ID, Kündigung zum Periodenende mit Grund; Links auf `/datenschutz` und `/agb` |
| Webhook-Endpunkt | `we_1Ul4rmBftWMj7BAIb8zrXp4f` | `https://coachwerk.vyronshop.de/api/stripe/webhook`, API-Version `2026-11-18.endive`, alle Ereignisse aus Abschnitt 3. **Deaktiviert**, bis die App unter der Domain läuft (sonst laufen Zustellungen ins Leere); beim Go-live im Dashboard aktivieren und das Signing-Secret als `STRIPE_WEBHOOK_SECRET` setzen |

### 5. Ablauf in der App

- Neue Organisation → 7 Tage Testphase im Tarif „Business“ (konfigurierbar über `system_settings` `billing.trial`).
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

#### Teststand Standardpreise (11.12.2026)

`tests/e2e/tarife-stripe.spec.ts` gegen die Sandbox „Coachwerk“ (lokale App, lokaler Supabase-Stack):

| Prüfung | Ergebnis |
|---|---|
| Je Tarif und Intervall „Tarif wählen“ → Checkout-Sitzung: angezeigter Betrag = `amount_total` = Stripe-Preis, EUR, Intervall, `livemode=false` | ✅ alle sechs Kombinationen |
| Monatsabo Professional (Testkarte Visa) → echte Ereignisse signiert an den Webhook, zweite Zustellung | ✅ Abo aktiv, monatlich, Rechnung 49,99 € bezahlt; Wiederholung `duplicate`, genau ein Abo |
| Jahresabo Professional, gleicher Ablauf | ✅ Abo aktiv, jährlich, Rechnung 499,90 € bezahlt; Wiederholung `duplicate`, genau ein Abo |
| Abweichende Preis-ID (Jahrespreis am Monatspreis) | ✅ nur diese Kombination gesperrt, Hinweis „Derzeit nicht buchbar“ |
| Ältere Preis-ID (1 €) im Webhook | ✅ als Bestandspreis dem Tarif Starter zugeordnet (`tests/rls/tarife.test.ts`) |

## Live-Betrieb (eingerichtet am 11.12.2026)

- Eigenes Live-Konto **„A-I-1 by VYRON“** in der Stripe-Organisation „VYRON“ (getrennt vom Vialwerk-Konto
  „VYRON Performance“, das nicht verändert wird). Nur Abonnements, kein Stripe Tax.
- **Steuer:** Kleinunternehmerregelung (§ 19 UStG) – Preise ohne Umsatzsteuer. Der Hinweis „Gemäß § 19 UStG wird
  keine Umsatzsteuer berechnet.“ steht als Standard-Fußzeile der Rechnungen im Stripe-Dashboard
  (*Einstellungen → Billing → Rechnungen*). Checkout erfasst Rechnungsanschrift (Pflicht) und optional die USt-IdNr.
- Live-Objekte wurden mit einem eingeschränkten Einrichtungsschlüssel (nur Produkte, Preise, Kundenportal,
  Webhook-Endpunkte) angelegt: Produkte „A-I-1 Starter/Professional/Business“, sechs Preise mit
  `lookup_key` `coachwerk_<tarif>_<intervall>_eur_<cent>` (Beträge aus Migration 20261211001800), eigene
  Portal-Konfiguration, Webhook-Endpunkt `https://coachwerk.vyronshop.de/api/stripe/webhook`.
- Produktion (Vercel, nur Environment „Production“): `STRIPE_SECRET_KEY` (Live-Laufzeitschlüssel, vom Betreiber
  direkt in Vercel eingetragen), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (pk_live), `STRIPE_WEBHOOK_SECRET` des
  Live-Endpunkts, `STRIPE_PORTAL_CONFIGURATION_ID`, `BILLING_ALLOW_LIVE=true`. Preview-Deployments behalten die
  Testschlüssel, teilen aber die Datenbank: Nach der Umstellung zeigen `plan_prices` auf Live-Preise, Checkout in
  Previews schlägt daher fehl (gewollt, keine Vermischung).
- Die Preisanzeige auf der Website steuert der Super-Admin-Schalter `billing.prices_published`.

## Ebene B – Kunde zahlt an den Coach (Phase 21, vorbereitet, nicht freigeschaltet)

- Ohne Stripe funktioniert die **manuelle Zahlungsdokumentation** inkl. Rechnungen sofort.
- Stripe Connect: Jedes Coaching-Unternehmen verbindet sein **eigenes** Stripe-Konto (eigenes Dashboard,
  Coach trägt Stripe-Gebühren und Verluste). Zahlungen laufen als **Direct Charges** auf diesem Konto; das
  Coachwerk-Plattformkonto sammelt keine Kundengelder ein. Optionale Plattformgebühr über
  `system_settings` `payments.platform_fee_bps` (Standard 0 = keine Gebühr).
- Zusätzlich erforderlich: `STRIPE_CONNECT_ENABLED=true` und `STRIPE_CONNECT_WEBHOOK_SECRET` (eigener Endpunkt
  `https://<domain>/api/stripe/connect-webhook`, Typ „Connected accounts“). Ereignisse: `account.updated`,
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
  `checkout.session.expired`, `charge.refunded`, `invoice.paid`, `invoice.payment_failed` (die beiden letzten für
  online gebuchte Abo-Pakete, „Jetzt buchen“ auf der Coach-Website).
- „Jetzt buchen“: Checkout auf dem Konto des Coaches (Einmalzahlung oder Abo), Metadaten nur `package_booking_id`,
  Produktname = Paketname, E-Mail für den Beleg. Ohne Webhook gleicht die Bestätigungsseite die Sitzung direkt mit
  Stripe ab. Voraussetzung im Stripe-Plattformkonto: Connect aktiviert (Sandbox und Live getrennt).
- Sicherheit: Eine Zahlung wird nur bestätigt, wenn das sendende Konto zur Organisation der Forderung gehört und der
  Betrag übereinstimmt. An Stripe gehen nur Betrag, Währung, „Coaching“ bzw. Rechnungsnummer und die Forderungs-ID.
- ⚖️ Vor Aktivierung prüfen: rechtliche Rolle der Plattform, Haftung, Zahlungsflüsse, steuerliche Behandlung,
  Stripe-Zulässigkeit (Connect-Plattformvereinbarung), Plattformgebühr.
- Teststand: Connect-Webhook mit lokal signierten Events geprüft (`tests/rls/stripe-connect-webhook.test.ts`);
  Onboarding, Zahlungslink und Erstattung über Stripe sind ohne Testschlüssel nicht geprüft.
