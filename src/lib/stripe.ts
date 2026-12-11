import "server-only";
import Stripe from "stripe";
import { brand } from "@/config/brand";

/**
 * Stripe-Konfiguration. Bis zur ausdrücklichen Freigabe sind ausschließlich Testschlüssel zulässig:
 * Live-Schlüssel werden ignoriert, solange BILLING_ALLOW_LIVE nicht "true" ist (wird nicht gesetzt).
 */
export function stripeConfig() {
  const secret = process.env.STRIPE_SECRET_KEY ?? "";
  const allowLive = process.env.BILLING_ALLOW_LIVE === "true";
  const isTest = /^(sk|rk)_test_/.test(secret);
  const isLive = /^(sk|rk)_live_/.test(secret);
  return {
    configured: isTest || (isLive && allowLive),
    liveKeyBlocked: isLive && !allowLive,
    webhookConfigured: /^whsec_/.test(process.env.STRIPE_WEBHOOK_SECRET ?? ""),
    allowLive,
    // Eigene Kundenportal-Konfiguration (bpc_…). Ohne Angabe nutzt Stripe die Standardkonfiguration des Kontos –
    // in einem mit anderen Produkten geteilten Konto zeigt das Portal sonst deren Titel und Links.
    portalConfiguration: /^bpc_[A-Za-z0-9]+$/.test(process.env.STRIPE_PORTAL_CONFIGURATION_ID ?? "") ? process.env.STRIPE_PORTAL_CONFIGURATION_ID! : undefined,
    // Eigenes Kundenportal für Nutzer-Abos (Tarifwechsel nur zwischen Nutzer-Tarifen); optional
    consumerPortalConfiguration: /^bpc_[A-Za-z0-9]+$/.test(process.env.STRIPE_CONSUMER_PORTAL_CONFIGURATION_ID ?? "") ? process.env.STRIPE_CONSUMER_PORTAL_CONFIGURATION_ID! : undefined,
  };
}

let client: Stripe | null = null;

/** Stripe-Client oder null, wenn kein zulässiger Schlüssel konfiguriert ist (keine vorgetäuschte Integration). */
export function getStripe(): Stripe | null {
  if (!stripeConfig().configured) return null;
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { appInfo: { name: brand.productName }, maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}

/** Signaturprüfung (HMAC-SHA256, Zeitfenster 5 min gegen Replay) – benötigt keinen API-Schlüssel. */
export function verifyStripeEvent(payload: string, signature: string | null, secret = process.env.STRIPE_WEBHOOK_SECRET): Stripe.Event {
  if (!secret) throw new Error("webhook_not_configured");
  if (!signature) throw new Error("invalid_signature");
  return Stripe.webhooks.constructEvent(payload, signature, secret, 300);
}

/**
 * Stripe Connect (Zahlungsebene B: Kunde → Coach). Zusätzlich zur Testschlüssel-Prüfung muss Connect ausdrücklich
 * freigeschaltet sein (STRIPE_CONNECT_ENABLED=true). Zahlungen laufen als Direct Charges über das Konto des Coaches.
 */
export function connectConfig() {
  const base = stripeConfig();
  return {
    enabled: base.configured && process.env.STRIPE_CONNECT_ENABLED === "true",
    webhookConfigured: /^whsec_/.test(process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? ""),
  };
}
