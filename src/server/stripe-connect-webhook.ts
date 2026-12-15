import "server-only";
import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/server";
import { expireBookingSession, provisionFromSession, recordSubscriptionInvoice } from "@/server/package-booking";

/**
 * Verarbeitung verifizierter Stripe-Connect-Events (Zahlungsebene B, Konten der Coaches).
 * Jede Zahlung wird nur angenommen, wenn das sendende Konto (event.account) zur Organisation der Forderung gehört.
 */
type Db = ReturnType<typeof createServiceClient>;
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

async function paymentForAccount(db: Db, account: string | undefined, filter: { session?: string; intent?: string }) {
  if (!account) return null;
  const { data: acc } = await db.from("payment_accounts").select("organization_id").eq("stripe_account_id", account).maybeSingle();
  if (!acc) return null;
  let q = db.from("coaching_payments").select("id, organization_id, status, amount_cents").eq("organization_id", acc.organization_id);
  if (filter.session) q = q.eq("stripe_checkout_session_id", filter.session);
  else if (filter.intent) q = q.eq("stripe_payment_intent_id", filter.intent);
  else return null;
  const { data } = await q.maybeSingle();
  return data;
}

async function audit(db: Db, orgId: string, action: string, id: string) {
  await db.from("audit_logs").insert({ organization_id: orgId, actor_id: null, action, entity_type: "coaching_payment", entity_id: id });
}

export async function handleConnectEvent(event: Stripe.Event): Promise<{ status: "processed" | "ignored" | "duplicate" }> {
  const db = createServiceClient();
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
      case "account.updated": {
        const a = event.data.object;
        const { data } = await db.from("payment_accounts").update({ charges_enabled: !!a.charges_enabled, payouts_enabled: !!a.payouts_enabled, details_submitted: !!a.details_submitted })
          .eq("stripe_account_id", a.id).select("organization_id");
        result = data?.length ? "processed" : "ignored";
        break;
      }
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object;
        if (s.metadata?.package_booking_id) { result = await provisionFromSession(s, event.account); break; }
        if (s.payment_status !== "paid") break;
        const p = await paymentForAccount(db, event.account, { session: s.id });
        if (!p || s.amount_total !== p.amount_cents) break;
        // Bezahlter Termin, dessen Reservierung schon abgelaufen ist (z. B. verzögerte Zahlart): trotzdem verbuchen –
        // die Datenbank stellt den Termin wieder her oder weist das Team auf die nötige Erstattung hin.
        const lateAppointment = p.status === "void"
          && Boolean((await db.from("appointments").select("id").eq("payment_id", p.id).limit(1)).data?.length);
        if (!["open", "failed"].includes(p.status) && !lateAppointment) break;
        await db.from("coaching_payments").update({
          status: "paid", method: "stripe", paid_at: new Date(event.created * 1000).toISOString(), stripe_payment_intent_id: idOf(s.payment_intent),
          checkout_url: null, checkout_expires_at: null,
        }).eq("id", p.id);
        await audit(db, p.organization_id, "payment.paid_stripe", p.id);
        result = "processed";
        break;
      }
      case "checkout.session.async_payment_failed": {
        if (event.data.object.metadata?.package_booking_id) {
          const { data } = await db.from("package_bookings").update({ status: "failed", error: "payment_failed" })
            .eq("id", event.data.object.metadata.package_booking_id).eq("stripe_checkout_session_id", event.data.object.id).eq("status", "pending").select("id");
          result = data?.length ? "processed" : "ignored";
          break;
        }
        const p = await paymentForAccount(db, event.account, { session: event.data.object.id });
        if (!p || p.status !== "open") break;
        await db.from("coaching_payments").update({ status: "failed", checkout_url: null, checkout_expires_at: null }).eq("id", p.id);
        await audit(db, p.organization_id, "payment.failed_stripe", p.id);
        result = "processed";
        break;
      }
      case "checkout.session.expired": {
        if (event.data.object.metadata?.package_booking_id) { result = await expireBookingSession(event.data.object, event.account); break; }
        const p = await paymentForAccount(db, event.account, { session: event.data.object.id });
        if (!p) break;
        await db.from("coaching_payments").update({ checkout_url: null, checkout_expires_at: null }).eq("id", p.id).eq("stripe_checkout_session_id", event.data.object.id);
        result = "processed";
        break;
      }
      case "invoice.paid":
        result = await recordSubscriptionInvoice(event.data.object, event.account, true);
        break;
      case "invoice.payment_failed":
        result = await recordSubscriptionInvoice(event.data.object, event.account, false);
        break;
      case "charge.refunded": {
        const c = event.data.object;
        const p = await paymentForAccount(db, event.account, { intent: idOf(c.payment_intent) ?? undefined });
        if (!p || !["paid", "partially_refunded", "refunded"].includes(p.status)) break;
        const refunded = Math.min(c.amount_refunded ?? 0, p.amount_cents);
        await db.from("coaching_payments").update({ refunded_cents: refunded, status: refunded >= p.amount_cents ? "refunded" : "partially_refunded" }).eq("id", p.id);
        await audit(db, p.organization_id, "payment.refunded_stripe", p.id);
        result = "processed";
        break;
      }
    }
    await db.from("stripe_events").update({ status: result, processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    return { status: result };
  } catch (e) {
    await db.from("stripe_events").update({ status: "failed", error: e instanceof Error ? e.message.slice(0, 200) : "error" }).eq("id", event.id);
    throw e;
  }
}
