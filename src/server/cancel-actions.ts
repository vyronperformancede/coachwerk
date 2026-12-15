"use server";

import { demoBlocked } from "@/server/demo";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type Stripe from "stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { intlTag } from "@/i18n/config";
import { requireClient, requirePermission } from "@/server/auth";
import { getStripe } from "@/lib/stripe";
import { rateLimit } from "@/lib/rate-limit";
import { refundCredit } from "@/server/coaching-billing";
import { resumeStripeSubscription } from "@/server/subscription-pause";
import { cancelInputSchema, cancelOptions, pauseEnd, PAUSE_MONTHS, RETENTION_PERCENT_OFF, type CancelReason } from "@/lib/cancel-flow";

type Audience = "coach" | "personal";
type Result = { ok: true; message: string; data?: Record<string, string> } | { ok: false; error: string };

/** Organisation, deren A-I-1-Abo die angemeldete Person verwalten darf. */
async function orgFor(audience: Audience): Promise<string | null> {
  if (audience === "coach") return (await requirePermission("billing.manage")).membership.organizationId;
  const ctx = await requireClient();
  return ctx.membership.kind === "personal" ? ctx.membership.organizationId : null;
}

async function load(orgId: string) {
  const db = createServiceClient();
  const { data } = await db.from("subscriptions")
    .select("status, interval, current_period_end, cancel_at_period_end, pause_until, retention_offer_used_at, stripe_subscription_id, manual_grant")
    .eq("organization_id", orgId).maybeSingle();
  if (!data) return null;
  const options = cancelOptions({
    status: data.status, interval: data.interval, cancelAtPeriodEnd: data.cancel_at_period_end, pauseUntil: data.pause_until,
    retentionUsed: Boolean(data.retention_offer_used_at), hasStripe: Boolean(data.stripe_subscription_id), manualGrant: Boolean(data.manual_grant),
  });
  return { db, row: data, options, subId: data.stripe_subscription_id! };
}

async function record(db: ReturnType<typeof createServiceClient>, orgId: string, audience: Audience, outcome: string, reason?: CancelReason, comment?: string) {
  await db.from("subscription_cancellations").insert({ organization_id: orgId, audience, outcome, reason: reason ?? null, comment: comment ?? null });
}

function revalidate(audience: Audience) {
  revalidatePath(audience === "coach" ? "/app/einstellungen/abo" : "/kunde/abo", "layout");
}

const audienceSchema = z.enum(["coach", "personal"]);

/** Kündigungsbestätigung in Textform (§ 312k Abs. 4 BGB): sofort per E-Mail an die kündigende Person. */
async function confirmCancellation(db: ReturnType<typeof createServiceClient>, orgId: string, endsAt: string | null) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return;
  const { data: profile } = await db.from("profiles").select("locale").eq("id", user.id).maybeSingle();
  const locale = profile?.locale ?? "de";
  const t = createTranslator(messagesFor(locale));
  const fmt = (iso: string, time: boolean) => new Intl.DateTimeFormat(intlTag(locale), time
    ? { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" } : { dateStyle: "long", timeZone: "Europe/Berlin" }).format(new Date(iso));
  await db.from("email_outbox").insert({
    organization_id: orgId, to_user_id: user.id, locale,
    subject_key: "emails.cancellation.subject",
    body: t("emails.cancellation.body", {
      received: fmt(new Date().toISOString(), true),
      end: endsAt ? t("emails.cancellation.endsAt", { date: fmt(endsAt, false) }) : t("emails.cancellation.endsNow"),
    }),
  });
}

/** Abo zum Ende des Abrechnungszeitraums kündigen (während einer Pause: sofort, Restguthaben wird erstattet). */
export async function cancelSubscriptionAction(audience: Audience, input: { reason?: string; comment?: string }): Promise<Result> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const aud = audienceSchema.parse(audience);
  const orgId = await orgFor(aud);
  if (!orgId) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`cancel-flow:${orgId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { reason, comment } = cancelInputSchema.parse(input);
  const stripe = getStripe();
  const s = await load(orgId);
  if (!stripe || !s || !s.options.canCancel) return { ok: false, error: "loyalty.cancel.errors.notPossible" };
  try {
    if (s.row.status === "paused") {
      const sub = await stripe.subscriptions.cancel(s.subId, { invoice_now: false, prorate: false });
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
      await refundCredit(stripe, customerId, `cancel-${s.subId}`);
      await s.db.from("subscriptions").update({ status: "canceled", pause_until: null, canceled_at: new Date().toISOString() }).eq("organization_id", orgId);
    } else {
      await stripe.subscriptions.update(s.subId, { cancel_at_period_end: true });
      await s.db.from("subscriptions").update({ cancel_at_period_end: true }).eq("organization_id", orgId);
    }
  } catch {
    return { ok: false, error: "billing.errors.stripe" };
  }
  await record(s.db, orgId, aud, "cancelled", reason, comment);
  await confirmCancellation(s.db, orgId, s.row.status === "paused" ? null : s.row.current_period_end);
  revalidate(aud);
  return { ok: true, message: "loyalty.cancel.done" };
}

/** Abo 1–3 Monate pausieren: kein Zugriff in der Pause, Restzeit als Guthaben, danach automatische Fortsetzung. */
export async function pauseSubscriptionAction(audience: Audience, months: number, input: { reason?: string; comment?: string }): Promise<Result> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const aud = audienceSchema.parse(audience);
  const m = z.number().int().refine((v) => (PAUSE_MONTHS as readonly number[]).includes(v)).safeParse(months);
  if (!m.success) return { ok: false, error: "errors.validation" };
  const orgId = await orgFor(aud);
  if (!orgId) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`cancel-flow:${orgId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { reason, comment } = cancelInputSchema.parse(input);
  const stripe = getStripe();
  const s = await load(orgId);
  if (!stripe || !s || !s.options.canPause) return { ok: false, error: "loyalty.cancel.errors.notPossible" };
  const until = pauseEnd(new Date(), m.data);
  try {
    const sub = await stripe.subscriptions.retrieve(s.subId);
    // Pausieren gibt es nur im flexiblen Abrechnungsmodus; ältere Abos werden einmalig umgestellt
    if ((sub as Stripe.Subscription & { billing_mode?: { type?: string } }).billing_mode?.type !== "flexible") {
      await stripe.subscriptions.migrate(s.subId, { billing_mode: { type: "flexible" } });
    }
    await stripe.subscriptions.pause(s.subId, { type: "subscription", bill_for: { unused_time_from: { type: "now" } }, invoicing_behavior: "invoice" },
      { idempotencyKey: `cancel-flow-pause-${s.subId}-${until.toISOString().slice(0, 10)}` });
    await s.db.from("subscriptions").update({ status: "paused", pause_until: until.toISOString() }).eq("organization_id", orgId);
  } catch {
    return { ok: false, error: "billing.errors.stripe" };
  }
  await record(s.db, orgId, aud, "paused", reason, comment);
  revalidate(aud);
  return { ok: true, message: "loyalty.cancel.paused", data: { date: until.toISOString().slice(0, 10) } };
}

/** Einmaliges Rückhol-Angebot annehmen: Rabatt auf die nächste Monatsrechnung, Abo läuft weiter. */
export async function acceptRetentionOfferAction(audience: Audience, input: { reason?: string; comment?: string }): Promise<Result> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const aud = audienceSchema.parse(audience);
  const orgId = await orgFor(aud);
  if (!orgId) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`cancel-flow:${orgId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { reason, comment } = cancelInputSchema.parse(input);
  const stripe = getStripe();
  const s = await load(orgId);
  if (!stripe || !s || !s.options.canDiscount || RETENTION_PERCENT_OFF === null) return { ok: false, error: "loyalty.cancel.errors.notPossible" };
  // Erst als genutzt markieren (verhindert doppelte Rabatte bei parallelen Klicks)
  const { data: claimed } = await s.db.from("subscriptions").update({ retention_offer_used_at: new Date().toISOString() })
    .eq("organization_id", orgId).is("retention_offer_used_at", null).select("organization_id");
  if (!claimed?.length) return { ok: false, error: "loyalty.cancel.errors.notPossible" };
  try {
    const couponId = `a1-retention-${RETENTION_PERCENT_OFF}-once`;
    await stripe.coupons.retrieve(couponId).catch(() =>
      stripe.coupons.create({ id: couponId, percent_off: RETENTION_PERCENT_OFF!, duration: "once", name: `Rückhol-Angebot ${RETENTION_PERCENT_OFF} %` }));
    const sub = await stripe.subscriptions.retrieve(s.subId);
    const existing = (sub.discounts ?? []).map((d) => ({ discount: typeof d === "string" ? d : d.id }));
    await stripe.subscriptions.update(s.subId, { discounts: [...existing, { coupon: couponId }] }, { idempotencyKey: `cancel-flow-offer-${s.subId}` });
  } catch {
    await s.db.from("subscriptions").update({ retention_offer_used_at: null }).eq("organization_id", orgId);
    return { ok: false, error: "billing.errors.stripe" };
  }
  await record(s.db, orgId, aud, "discount", reason, comment);
  revalidate(aud);
  return { ok: true, message: "loyalty.cancel.discounted", data: { percent: String(RETENTION_PERCENT_OFF) } };
}

/** Pause vorzeitig beenden (Abo läuft ab heute weiter, Guthaben wird mit der ersten Rechnung verrechnet). */
export async function resumeSubscriptionAction(audience: Audience): Promise<Result> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const aud = audienceSchema.parse(audience);
  const orgId = await orgFor(aud);
  if (!orgId) return { ok: false, error: "errors.forbidden" };
  if (!rateLimit(`cancel-flow:${orgId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  const s = await load(orgId);
  if (!stripe || !s || !s.options.canResume) return { ok: false, error: "loyalty.cancel.errors.notPossible" };
  try {
    await resumeStripeSubscription(stripe, s.subId);
    await s.db.from("subscriptions").update({ status: "active", pause_until: null }).eq("organization_id", orgId);
  } catch {
    return { ok: false, error: "billing.errors.stripe" };
  }
  await record(s.db, orgId, aud, "resumed");
  revalidate(aud);
  return { ok: true, message: "loyalty.cancel.resumed" };
}
