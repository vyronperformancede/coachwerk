import "server-only";
import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";

/**
 * Nutzer-Abo während einer Coach-Betreuung (Konzept-Entscheidung vom 11.12.2026):
 *   pause_pending  → Stripe-Abo pausieren, Restzeit ab jetzt als Guthaben gutschreiben
 *   resume_pending → nach Ende der Betreuung fortsetzen; neuer Zeitraum ab heute, Guthaben wird mit der ersten Rechnung verrechnet
 *   cancel_pending → Kündigung während der Pause: Abo beenden, verbleibendes Guthaben anteilig auf die letzte Zahlung erstatten
 * Idempotent; Fehler werden je Anfrage festgehalten (billing_state = failed) und nicht erneut automatisch versucht.
 * Keine personenbezogenen Daten in Stripe-Metadaten oder Beschreibungen.
 */
type Row = { id: string; personal_org_id: string; billing_state: string };

async function subscriptionId(db: ReturnType<typeof createServiceClient>, org: string) {
  const { data } = await db.from("subscriptions").select("stripe_subscription_id").eq("organization_id", org).maybeSingle();
  return data?.stripe_subscription_id ?? null;
}

/** Verbleibendes Kundenguthaben (Cent, positiv) auf die jüngste erfolgreiche Zahlung erstatten und das Guthaben ausbuchen. */
export async function refundCredit(stripe: Stripe, customerId: string, requestId: string): Promise<number> {
  const customer = await stripe.customers.retrieve(customerId);
  if (customer.deleted) return 0;
  const credit = Math.max(0, -(customer.balance ?? 0));
  if (credit === 0) return 0;
  const charges = await stripe.charges.list({ customer: customerId, limit: 20 });
  let left = credit;
  for (const ch of charges.data) {
    if (left <= 0) break;
    if (ch.status !== "succeeded" || ch.refunded) continue;
    const refundable = ch.amount - ch.amount_refunded;
    if (refundable <= 0) continue;
    const amount = Math.min(left, refundable);
    await stripe.refunds.create({ charge: ch.id, amount, reason: "requested_by_customer" }, { idempotencyKey: `coach-pause-refund-${requestId}-${ch.id}` });
    left -= amount;
  }
  const refunded = credit - left;
  if (refunded > 0) {
    await stripe.customers.createBalanceTransaction(customerId, { amount: refunded, currency: customer.currency ?? "eur", description: "Erstattung Restguthaben" },
      { idempotencyKey: `coach-pause-balance-${requestId}` });
  }
  return refunded;
}

export async function processCoachingBilling(limit = 20, onlyId?: string) {
  const stripe = getStripe();
  const db = createServiceClient();
  let q = db.from("coach_requests").select("id, personal_org_id, billing_state")
    .in("billing_state", ["pause_pending", "resume_pending", "cancel_pending"]).order("billing_updated_at").limit(limit);
  if (onlyId) q = q.eq("id", onlyId);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  if (!stripe) return { skipped: rows.length };
  let done = 0, failed = 0;
  for (const r of rows) {
    const set = (billing_state: string, billing_error: string | null = null) =>
      db.from("coach_requests").update({ billing_state, billing_error, billing_updated_at: new Date().toISOString() }).eq("id", r.id).eq("billing_state", r.billing_state);
    try {
      const subId = await subscriptionId(db, r.personal_org_id);
      if (!subId) { await set(r.billing_state === "pause_pending" ? "none" : r.billing_state === "resume_pending" ? "resumed" : "cancelled"); done++; continue; }
      const sub = await stripe.subscriptions.retrieve(subId);
      if (r.billing_state === "pause_pending") {
        if (sub.status !== "paused" && sub.status !== "canceled") {
          await stripe.subscriptions.pause(subId, { type: "subscription", bill_for: { unused_time_from: { type: "now" } }, invoicing_behavior: "invoice" },
            { idempotencyKey: `coach-pause-${r.id}` });
        }
        await set(sub.status === "canceled" ? "cancelled" : "paused");
      } else if (r.billing_state === "resume_pending") {
        if (sub.status === "paused") {
          const resumed = await stripe.subscriptions.resume(subId, { billing_cycle_anchor: { type: "now" }, proration_behavior: "none" }, { idempotencyKey: `coach-resume-${r.id}` });
          // Die Fortsetzungsrechnung (Preis abzüglich Guthaben) sofort mit der hinterlegten Zahlungsmethode begleichen;
          // ohne Zahlung bleibt das Abo laut Stripe pausiert.
          const invoiceId = typeof resumed.latest_invoice === "string" ? resumed.latest_invoice : resumed.latest_invoice?.id;
          if (invoiceId) {
            const inv = await stripe.invoices.retrieve(invoiceId);
            if (inv.status === "open") await stripe.invoices.pay(invoiceId, {}, { idempotencyKey: `coach-resume-pay-${r.id}` });
          }
        }
        await set("resumed");
      } else {
        if (sub.status !== "canceled") await stripe.subscriptions.cancel(subId, { invoice_now: false, prorate: false });
        const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        await refundCredit(stripe, customerId, r.id);
        await set("cancelled");
      }
      done++;
    } catch (e) {
      failed++;
      await set("failed", (e instanceof Error ? e.message : "stripe_error").slice(0, 300));
    }
  }
  return { done, failed };
}
