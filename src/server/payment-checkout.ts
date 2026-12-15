import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { connectConfig, getStripe } from "@/lib/stripe";
import { publicEnv } from "@/lib/env";

export type CheckoutResult = { ok: true; url?: string } | { ok: false; error: string };
export interface CheckoutOptions {
  /** Pfade (ohne Domain) für Rückkehr nach Zahlung bzw. Abbruch; Standard: Zahlungsübersicht der Kunden-App */
  successPath?: string;
  cancelPath?: string;
  /** Neutraler Produktname für den Stripe-Beleg (z. B. Name des Termintyps); ohne Angabe „Coaching“ bzw. Rechnungsnummer */
  productName?: string;
  /** Ablauf der Checkout-Session in Minuten (Stripe: mindestens 30) */
  expiresInMinutes?: number;
}
const base = () => publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

/**
 * Stripe-Checkout als Direct Charge auf dem Konto des Coaches für eine offene Forderung erzeugen.
 * Aufrufer prüfen vorher die Berechtigung (Team: payments.manage; Kunde: eigene Kurs-Kaufanfrage).
 * Keine Coaching- oder Kursinhalte an Stripe, nur Rechnungsnummer bzw. ein neutraler Name.
 */
export async function createCheckoutForPayment(paymentId: string, organizationId: string, opts: CheckoutOptions = {}): Promise<CheckoutResult> {
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return { ok: false, error: "payments.errors.connectDisabled" };
  const service = createServiceClient();
  const { data: p } = await service.from("coaching_payments").select("id, status, amount_cents, currency, invoice_number, stripe_checkout_session_id")
    .eq("id", paymentId).eq("organization_id", organizationId).maybeSingle();
  if (!p) return { ok: false, error: "errors.forbidden" };
  if (p.status !== "open") return { ok: false, error: "payments.errors.status" };
  const { data: acc } = await service.from("payment_accounts").select("stripe_account_id, charges_enabled").eq("organization_id", organizationId).maybeSingle();
  if (!acc?.charges_enabled) return { ok: false, error: "payments.errors.connectNotReady" };
  const { data: fee } = await service.from("system_settings").select("value").eq("key", "payments.platform_fee_bps").maybeSingle();
  const feeBps = Math.max(0, Math.min(2000, Number(fee?.value ?? 0) || 0));
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: p.currency.toLowerCase(), unit_amount: p.amount_cents, product_data: { name: opts.productName?.slice(0, 120) || (p.invoice_number ? `Coaching – ${p.invoice_number}` : "Coaching") } } }],
      payment_intent_data: { ...(feeBps > 0 ? { application_fee_amount: Math.floor((p.amount_cents * feeBps) / 10000) } : {}), metadata: { coaching_payment_id: p.id } },
      metadata: { coaching_payment_id: p.id },
      client_reference_id: p.id,
      success_url: `${base()}${opts.successPath ?? "/kunde/zahlungen?zahlung=erfolg"}`,
      cancel_url: `${base()}${opts.cancelPath ?? "/kunde/zahlungen?zahlung=abgebrochen"}`,
      ...(opts.expiresInMinutes ? { expires_at: Math.floor(Date.now() / 1000) + Math.max(30, opts.expiresInMinutes) * 60 } : {}),
    }, { stripeAccount: acc.stripe_account_id, idempotencyKey: `paylink-${p.id}-${p.stripe_checkout_session_id ?? "first"}` });
    await service.from("coaching_payments").update({
      stripe_checkout_session_id: session.id, checkout_url: session.url, checkout_expires_at: session.expires_at ? new Date(session.expires_at * 1000).toISOString() : null,
    }).eq("id", p.id).eq("organization_id", organizationId);
    return { ok: true, url: session.url ?? undefined };
  } catch {
    return { ok: false, error: "payments.errors.stripe" };
  }
}

/** Offene Checkout-Session einer Forderung bei Stripe beenden (z. B. Kunde sagt unbezahlten Termin ab). Fehler werden ignoriert. */
export async function expireCheckoutForPayment(paymentId: string, organizationId: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return;
  const service = createServiceClient();
  const { data: p } = await service.from("coaching_payments").select("stripe_checkout_session_id, status").eq("id", paymentId).eq("organization_id", organizationId).maybeSingle();
  if (!p?.stripe_checkout_session_id) return;
  const { data: acc } = await service.from("payment_accounts").select("stripe_account_id").eq("organization_id", organizationId).maybeSingle();
  if (!acc) return;
  try {
    await stripe.checkout.sessions.expire(p.stripe_checkout_session_id, {}, { stripeAccount: acc.stripe_account_id });
  } catch { /* bereits abgelaufen oder bezahlt */ }
}
