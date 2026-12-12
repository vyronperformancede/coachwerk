import "server-only";
import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { publicEnv } from "@/lib/env";
import { recordPromoRedemption } from "@/server/promo";

/**
 * Verarbeitung verifizierter Stripe-Events (Zahlungsebene A). Idempotent über `stripe_events`,
 * veraltete Events werden über `stripe_event_created` erkannt und ignoriert.
 * Es werden keine personenbezogenen Coaching-Daten an Stripe gesendet oder von dort übernommen.
 */
const SUB_STATUSES = new Set(["trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused"]);
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ts = (n: number | null | undefined) => (n ? new Date(n * 1000).toISOString() : null);
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

type Db = ReturnType<typeof createServiceClient>;

/** Ende des Zugangs: Periodenende bzw. ein früher geplanter Kündigungszeitpunkt (`cancel_at`). */
const endOf = (sub: Stripe.Subscription, periodEnd: number | undefined) =>
  sub.cancel_at && (!periodEnd || sub.cancel_at < periodEnd) ? sub.cancel_at : periodEnd;

async function orgForCustomer(db: Db, customerId: string | null, metadataOrg?: string | null): Promise<string | null> {
  if (customerId) {
    const { data } = await db.from("stripe_customers").select("organization_id").eq("stripe_customer_id", customerId).maybeSingle();
    if (data) return data.organization_id;
  }
  if (metadataOrg && uuidRe.test(metadataOrg)) {
    const { data } = await db.from("organizations").select("id").eq("id", metadataOrg).maybeSingle();
    if (data && customerId) await db.from("stripe_customers").upsert({ organization_id: data.id, stripe_customer_id: customerId }, { onConflict: "organization_id", ignoreDuplicates: true });
    return data?.id ?? null;
  }
  return null;
}

async function applySubscription(db: Db, sub: Stripe.Subscription, eventCreated: number): Promise<"processed" | "ignored"> {
  const customerId = idOf(sub.customer);
  const orgId = await orgForCustomer(db, customerId, sub.metadata?.organization_id);
  if (!orgId) return "ignored";
  const item = sub.items?.data?.[0];
  const priceId = item?.price?.id ?? null;
  const { data: stdPrice } = priceId ? await db.from("plan_prices").select("plan_id, interval").eq("stripe_price_id", priceId).maybeSingle() : { data: null };
  // Einführungs- oder Bestandskundenpreis (Preisvariante) gehört ebenfalls zu einem Tarif
  const { data: variantPrice } = priceId && !stdPrice ? await db.from("plan_price_variants").select("plan_id, interval").eq("stripe_price_id", priceId).maybeSingle() : { data: null };
  const price = stdPrice ?? variantPrice;
  const { data: existing } = await db.from("subscriptions").select("id, plan_id, stripe_event_created, stripe_subscription_id").eq("organization_id", orgId).maybeSingle();
  // Veraltetes Event (Stripe garantiert keine Reihenfolge)
  if (existing?.stripe_event_created && new Date(existing.stripe_event_created).getTime() > eventCreated * 1000 && existing.stripe_subscription_id === sub.id) return "ignored";
  const planId = price?.plan_id ?? existing?.plan_id;
  if (!planId) return "ignored";
  const status = SUB_STATUSES.has(sub.status) ? sub.status : "incomplete";
  const row = {
    organization_id: orgId, plan_id: planId, status: status as "active", interval: (price?.interval ?? null) as "month" | "year" | null,
    stripe_subscription_id: sub.id, stripe_price_id: priceId, trial_end: ts(sub.trial_end), current_period_end: ts(endOf(sub, item?.current_period_end)),
    // Kundenportal und Dashboard planen Kündigungen inzwischen über `cancel_at` statt `cancel_at_period_end`
    cancel_at_period_end: Boolean(sub.cancel_at_period_end || (sub.cancel_at && sub.status !== "canceled")), canceled_at: ts(sub.canceled_at), stripe_event_created: new Date(eventCreated * 1000).toISOString(),
    // Ein Stripe-Abo ersetzt eine manuelle Tarifvergabe durch den Super-Admin
    manual_grant: false, manual_until: null, manual_note: null,
  };
  const { error } = await db.from("subscriptions").upsert(row, { onConflict: "organization_id" });
  if (error) throw new Error(`subscription_upsert:${error.code}`);
  await db.from("audit_logs").insert({ organization_id: orgId, actor_id: null, action: "billing.subscription_updated", entity_type: "subscription", entity_id: sub.id, metadata: { status } });
  return "processed";
}

async function applyInvoice(db: Db, inv: Stripe.Invoice): Promise<"processed" | "ignored"> {
  if (!inv.id) return "ignored";
  const orgId = await orgForCustomer(db, idOf(inv.customer), inv.parent?.subscription_details?.metadata?.organization_id);
  if (!orgId) return "ignored";
  const { error } = await db.from("billing_invoices").upsert({
    organization_id: orgId, stripe_invoice_id: inv.id, number: inv.number ?? null, status: inv.status ?? "draft", amount_due: inv.amount_due ?? 0,
    amount_paid: inv.amount_paid ?? 0, currency: (inv.currency ?? "eur").toUpperCase(), hosted_invoice_url: inv.hosted_invoice_url ?? null,
    invoice_pdf: inv.invoice_pdf ?? null, period_start: ts(inv.period_start), period_end: ts(inv.period_end),
    attempted_at: inv.attempted ? new Date().toISOString() : null,
  }, { onConflict: "stripe_invoice_id" });
  if (error) throw new Error(`invoice_upsert:${error.code}`);
  return "processed";
}

/** Bestellbestätigung für Verbraucher-Abos (§ 312f BGB): Vertragstext- und Widerrufslinks, Hinweis auf das Verlangen des Beginns. */
async function confirmConsumerOrder(db: Db, orgId: string) {
  const { data: org } = await db.from("organizations").select("kind, created_by").eq("id", orgId).maybeSingle();
  if (org?.kind !== "personal" || !org.created_by) return;
  const { data: profile } = await db.from("profiles").select("locale").eq("id", org.created_by).maybeSingle();
  const t = createTranslator(messagesFor(profile?.locale));
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  await db.from("email_outbox").insert({
    organization_id: orgId, to_user_id: org.created_by, locale: profile?.locale ?? "de",
    subject_key: "emails.order.subject",
    body: t("emails.order.body", { terms: `${site}/nutzungsbedingungen`, withdrawal: `${site}/widerruf` }),
  });
}

export async function handleStripeEvent(event: Stripe.Event): Promise<{ status: "processed" | "ignored" | "duplicate" }> {
  const db = createServiceClient();
  // Idempotenz: Event nur einmal verarbeiten
  const { data: prior } = await db.from("stripe_events").select("status").eq("id", event.id).maybeSingle();
  if (prior && (prior.status === "processed" || prior.status === "ignored")) return { status: "duplicate" };
  if (!prior) {
    const { error } = await db.from("stripe_events").insert({ id: event.id, type: event.type, livemode: event.livemode });
    if (error?.code === "23505") return { status: "duplicate" };
    if (error) throw new Error("event_store");
  }
  try {
    let result: "processed" | "ignored" = "ignored";
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        const orgId = s.client_reference_id && uuidRe.test(s.client_reference_id) ? s.client_reference_id : null;
        if (orgId && s.customer) {
          await orgForCustomer(db, idOf(s.customer), orgId);
          if (s.mode === "subscription") await confirmConsumerOrder(db, orgId);
          // Gutschein-Auswertung (nur eigene, im Admin-Bereich angelegte Codes)
          await recordPromoRedemption(db, s, orgId);
          result = "processed";
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        result = await applySubscription(db, event.data.object, event.created);
        break;
      case "invoice.finalized":
      case "invoice.paid":
      case "invoice.payment_failed":
      case "invoice.voided":
      case "invoice.marked_uncollectible":
        result = await applyInvoice(db, event.data.object);
        break;
    }
    await db.from("stripe_events").update({ status: result, processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    return { status: result };
  } catch (e) {
    await db.from("stripe_events").update({ status: "failed", error: e instanceof Error ? e.message.slice(0, 200) : "error" }).eq("id", event.id);
    throw e;
  }
}
