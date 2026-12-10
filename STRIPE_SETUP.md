# Stripe – Einrichtung (Testmodus)

Noch nicht implementiert (Phase 20/21). Vorgesehene Architektur:

- **Ebene A (Coach → Plattform):** Stripe Billing, Checkout, Customer Portal; Webhook `/api/stripe/webhook` mit
  Signaturprüfung und idempotenter Verarbeitung über Tabelle `stripe_events`.
- **Ebene B (Kunde → Coach):** Stripe Connect mit eigenen Konten der Coaches (voraussichtlich Express/Standard,
  Direct Charges). Keine Kundengelder über das Plattformkonto. Rechtliche/steuerliche Prüfung vor Livegang.
- Keine Gesundheits-, Trainings- oder Ernährungsdaten in Stripe-Metadaten.

Benötigt: `STRIPE_SECRET_KEY` (sk_test_…), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (pk_test_…), `STRIPE_WEBHOOK_SECRET`.
