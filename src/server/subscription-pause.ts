import "server-only";
import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";

/** Fortsetzen und die Fortsetzungsrechnung (Preis abzüglich Guthaben) sofort begleichen; ohne Zahlung bliebe das Abo pausiert. */
export async function resumeStripeSubscription(stripe: Stripe, subId: string) {
  const resumed = await stripe.subscriptions.resume(subId, { billing_cycle_anchor: { type: "now" }, proration_behavior: "none" },
    { idempotencyKey: `cancel-flow-resume-${subId}-${new Date().toISOString().slice(0, 10)}` });
  const invoiceId = typeof resumed.latest_invoice === "string" ? resumed.latest_invoice : resumed.latest_invoice?.id;
  if (invoiceId) {
    const inv = await stripe.invoices.retrieve(invoiceId);
    if (inv.status === "open") await stripe.invoices.pay(invoiceId);
  }
}

/**
 * Job: selbst gewählte Pausen (Kündigungsseite) nach Ablauf fortsetzen. Pausen wegen einer Coach-Betreuung
 * haben kein `pause_until` und bleiben unberührt.
 */
export async function resumeDuePauses(limit = 20) {
  const stripe = getStripe();
  const db = createServiceClient();
  const { data } = await db.from("subscriptions").select("organization_id, stripe_subscription_id")
    .eq("status", "paused").not("pause_until", "is", null).lte("pause_until", new Date().toISOString()).limit(limit);
  if (!stripe) return { skipped: (data ?? []).length };
  let done = 0, failed = 0;
  for (const r of data ?? []) {
    try {
      if (r.stripe_subscription_id) await resumeStripeSubscription(stripe, r.stripe_subscription_id);
      await db.from("subscriptions").update({ status: "active", pause_until: null }).eq("organization_id", r.organization_id);
      done++;
    } catch {
      failed++;
    }
  }
  return { done, failed };
}

/** Zustand für die Kündigungsseite (nach Berechtigungsprüfung durch die Seite; Kunden lesen `subscriptions` nicht per RLS). */
export async function loadCancelState(orgId: string) {
  const { data } = await createServiceClient().from("subscriptions")
    .select("status, interval, cancel_at_period_end, pause_until, retention_offer_used_at, stripe_subscription_id, manual_grant, current_period_end, trial_end")
    .eq("organization_id", orgId).maybeSingle();
  if (!data) return null;
  return {
    state: {
      status: data.status as string, interval: data.interval, cancelAtPeriodEnd: data.cancel_at_period_end, pauseUntil: data.pause_until,
      retentionUsed: Boolean(data.retention_offer_used_at), hasStripe: Boolean(data.stripe_subscription_id), manualGrant: Boolean(data.manual_grant),
    },
    periodEnd: data.status === "trialing" ? data.trial_end : data.current_period_end,
  };
}
