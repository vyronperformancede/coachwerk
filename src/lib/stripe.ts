import "server-only";
import Stripe from "stripe";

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
  };
}

let client: Stripe | null = null;

/** Stripe-Client oder null, wenn kein zulässiger Schlüssel konfiguriert ist (keine vorgetäuschte Integration). */
export function getStripe(): Stripe | null {
  if (!stripeConfig().configured) return null;
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { appInfo: { name: "VYRON Coaching Suite" }, maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}

/** Signaturprüfung (HMAC-SHA256, Zeitfenster 5 min gegen Replay) – benötigt keinen API-Schlüssel. */
export function verifyStripeEvent(payload: string, signature: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("webhook_not_configured");
  if (!signature) throw new Error("invalid_signature");
  return Stripe.webhooks.constructEvent(payload, signature, secret, 300);
}
