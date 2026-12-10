"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { connectConfig, getStripe } from "@/lib/stripe";
import { publicEnv } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeIban, parseMoney } from "@/lib/money";
import type { ActionState } from "@/lib/action-state";

type Simple = { ok: true; url?: string } | { ok: false; error: string };
const uuid = z.string().uuid();
const optDate = z.union([z.literal(""), z.iso.date()]).transform((v) => v || null);
const base = () => publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("plan_feature_payments")) return "payments.errors.featureLocked";
  if (m.includes("payment_locked") || m.includes("column_protected")) return "payments.errors.locked";
  if (m.includes("invalid_status") || m.includes("stripe_via_webhook") || m.includes("stripe_refund_via_stripe")) return "payments.errors.status";
  if (m.includes("refund_exceeds") || m.includes("invalid_amount")) return "payments.errors.refundExceeds";
  if (m.includes("issuer_incomplete")) return "payments.errors.issuerIncomplete";
  if (m.includes("recipient_incomplete")) return "payments.errors.recipientIncomplete";
  if (m.includes("tax_id_missing")) return "payments.errors.taxIdMissing";
  if (m.includes("invoice_exists")) return "payments.errors.invoiceExists";
  if (m.includes("forbidden")) return "errors.forbidden";
  return "errors.generic";
}

async function managePayments() {
  await requireFeature("payments");
  return requirePermission("payments.manage");
}

function touch(id?: string) {
  revalidatePath("/app/zahlungen");
  if (id) revalidatePath(`/app/zahlungen/${id}`);
  revalidatePath("/kunde/zahlungen");
}

const paymentSchema = z.object({
  clientId: uuid,
  contractId: z.union([z.literal(""), uuid]).transform((v) => v || null),
  description: z.string().trim().min(1).max(200),
  dueDate: optDate,
  periodStart: optDate,
  periodEnd: optDate,
});

export async function createPaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await managePayments();
  const parsed = paymentSchema.safeParse(Object.fromEntries(form));
  const amount = parseMoney(form.get("amount"));
  if (!parsed.success || amount === "invalid" || amount == null || amount < 1) {
    return { error: "errors.validation", fieldErrors: amount === "invalid" || amount == null ? { amount: "errors.validation" } : {} };
  }
  const p = parsed.data;
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("coaching_payments").insert({
    id, organization_id: membership.organizationId, client_id: p.clientId, contract_id: p.contractId, description: p.description, amount_cents: amount,
    due_date: p.dueDate, service_period_start: p.periodStart, service_period_end: p.periodEnd,
  });
  if (error) return { error: mapError(error.message) };
  touch();
  redirect(`/app/zahlungen/${id}?neu=1`);
}

export async function updatePaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await managePayments();
  const id = uuid.safeParse(form.get("id"));
  const parsed = paymentSchema.omit({ clientId: true, contractId: true }).safeParse(Object.fromEntries(form));
  const amount = parseMoney(form.get("amount"));
  if (!id.success || !parsed.success || amount === "invalid" || amount == null || amount < 1) return { error: "errors.validation" };
  const p = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("coaching_payments").update({
    description: p.description, amount_cents: amount, due_date: p.dueDate, service_period_start: p.periodStart, service_period_end: p.periodEnd,
  }).eq("id", id.data).select("id");
  if (error || !data?.length) return { error: error ? mapError(error.message) : "errors.forbidden" };
  touch(id.data);
  return { ok: true, message: "payments.saved" };
}

export async function recordPaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await managePayments();
  const parsed = z.object({
    id: uuid, method: z.enum(["bank_transfer", "cash", "card_terminal", "paypal", "other"]), paidAt: optDate, reference: z.string().trim().max(120).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_payment", {
    p_payment: parsed.data.id, p_method: parsed.data.method, p_paid_at: parsed.data.paidAt ? `${parsed.data.paidAt}T12:00:00Z` : undefined, p_reference: parsed.data.reference || undefined,
  });
  if (error) return { error: mapError(error.message) };
  touch(parsed.data.id);
  return { ok: true, message: "payments.saved" };
}

async function simpleRpc(fn: "mark_payment_failed" | "reopen_payment" | "void_payment", id: string): Promise<Simple> {
  await managePayments();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_payment: id });
  if (error) return { ok: false, error: mapError(error.message) };
  touch(id);
  return { ok: true };
}
export async function markPaymentFailedAction(id: string) { return simpleRpc("mark_payment_failed", id); }
export async function reopenPaymentAction(id: string) { return simpleRpc("reopen_payment", id); }
export async function voidPaymentAction(id: string) { return simpleRpc("void_payment", id); }

export async function deletePaymentAction(id: string): Promise<Simple> {
  await managePayments();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.from("coaching_payments").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "payments.errors.locked" };
  touch();
  redirect("/app/zahlungen");
}

/** Erstattung: manuelle Zahlungen werden dokumentiert, Stripe-Zahlungen auf dem Konto des Coaches erstattet. */
export async function refundPaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await managePayments();
  const id = uuid.safeParse(form.get("id"));
  const amount = parseMoney(form.get("amount"));
  if (!id.success || amount === "invalid" || amount == null || amount < 1) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: p } = await supabase.from("coaching_payments").select("id, method, status, amount_cents, refunded_cents, stripe_payment_intent_id").eq("id", id.data).maybeSingle();
  if (!p) return { error: "errors.forbidden" };
  if (p.method !== "stripe") {
    const { error } = await supabase.rpc("record_refund", { p_payment: p.id, p_amount_cents: amount });
    if (error) return { error: mapError(error.message) };
  } else {
    if (!["paid", "partially_refunded"].includes(p.status) || !p.stripe_payment_intent_id) return { error: "payments.errors.status" };
    if (p.refunded_cents + amount > p.amount_cents) return { error: "payments.errors.refundExceeds" };
    const stripe = getStripe();
    const account = await supabase.from("payment_accounts").select("stripe_account_id").eq("organization_id", membership.organizationId).maybeSingle();
    if (!stripe || !connectConfig().enabled || !account.data) return { error: "payments.errors.connectDisabled" };
    try {
      // Status wird über den Connect-Webhook (charge.refunded) übernommen
      await stripe.refunds.create({ payment_intent: p.stripe_payment_intent_id, amount },
        { stripeAccount: account.data.stripe_account_id, idempotencyKey: `refund-${p.id}-${p.refunded_cents}-${amount}` });
    } catch {
      return { error: "payments.errors.stripe" };
    }
    await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: "payment.refund_requested", p_entity_type: "coaching_payment", p_entity_id: p.id, p_metadata: { amount_cents: amount } });
  }
  touch(p.id);
  return { ok: true, message: "payments.saved" };
}

export async function issueInvoiceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await managePayments();
  const parsed = z.object({
    id: uuid, name: z.string().trim().min(1).max(160), address: z.string().trim().min(1).max(200),
    postalCode: z.string().trim().max(20), city: z.string().trim().min(1).max(100), country: z.string().trim().max(60).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "payments.errors.recipientIncomplete" };
  const { id, ...recipient } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("issue_invoice", { p_payment: id, p_recipient: recipient });
  if (error) return { error: mapError(error.message) };
  touch(id);
  return { ok: true, message: "payments.saved" };
}

export async function savePaymentSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await managePayments();
  const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
  const parsed = z.object({
    invoice_prefix: z.string().trim().regex(/^[A-Za-z0-9._/-]{0,12}$/),
    next_invoice_number: z.coerce.number().int().min(1).max(99_999_999).optional(),
    tax_mode: z.enum(["standard", "small_business", "none"]),
    tax_rate: z.string().trim().regex(/^\d{1,2}([.,]\d{1,2})?$/),
    tax_number: opt(40), payment_terms_days: z.coerce.number().int().min(0).max(120),
    account_holder: opt(120), bic: z.string().trim().toUpperCase().regex(/^([A-Z0-9]{8}([A-Z0-9]{3})?)?$/).transform((v) => v || null),
    bank_name: opt(120), invoice_footer: opt(2000),
  }).safeParse(Object.fromEntries(form));
  const iban = normalizeIban(form.get("iban"));
  if (iban === "invalid") return { error: "payments.errors.iban", fieldErrors: { iban: "payments.errors.iban" } };
  if (!parsed.success) return { error: "errors.validation" };
  const { tax_rate, next_invoice_number, ...rest } = parsed.data;
  const values = { ...rest, iban, tax_rate_bps: Math.round(Number(tax_rate.replace(",", ".")) * 100) };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("payment_settings").select("organization_id").eq("organization_id", membership.organizationId).maybeSingle();
  const { error } = existing
    ? await supabase.from("payment_settings").update(values).eq("organization_id", membership.organizationId)
    : await supabase.from("payment_settings").insert({ ...values, organization_id: membership.organizationId, next_invoice_number: next_invoice_number ?? 1 });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/app/zahlungen/einstellungen");
  return { ok: true, message: "payments.saved" };
}

// ---------------------------------------------------------------------
// Stripe Connect (vorbereitet; nur Testmodus und nur mit STRIPE_CONNECT_ENABLED)
// ---------------------------------------------------------------------

/** Eigenes Stripe-Konto des Coaching-Unternehmens anlegen bzw. Onboarding fortsetzen. */
export async function connectStripeAction(): Promise<Simple> {
  const { membership } = await managePayments();
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return { ok: false, error: "payments.errors.connectDisabled" };
  if (!rateLimit(`connect:${membership.organizationId}`, 5, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const service = createServiceClient();
  try {
    let { data: acc } = await service.from("payment_accounts").select("stripe_account_id").eq("organization_id", membership.organizationId).maybeSingle();
    if (!acc) {
      const { data: org } = await service.from("organizations").select("country").eq("id", membership.organizationId).single();
      // Konto gehört dem Coach (eigenes Dashboard, Coach trägt Gebühren und Verluste) → Direct Charges
      const account = await stripe.accounts.create({
        country: org?.country || "DE",
        controller: { stripe_dashboard: { type: "full" }, fees: { payer: "account" }, losses: { payments: "stripe" } },
        metadata: { organization_id: membership.organizationId },
      }, { idempotencyKey: `connect-account-${membership.organizationId}` });
      await service.from("payment_accounts").upsert({ organization_id: membership.organizationId, stripe_account_id: account.id, livemode: !(process.env.STRIPE_SECRET_KEY ?? "").includes("_test_") }, { onConflict: "organization_id", ignoreDuplicates: true });
      acc = (await service.from("payment_accounts").select("stripe_account_id").eq("organization_id", membership.organizationId).single()).data!;
      await service.from("audit_logs").insert({ organization_id: membership.organizationId, actor_id: null, action: "payments.connect_created", entity_type: "payment_account", entity_id: acc.stripe_account_id });
    }
    const link = await stripe.accountLinks.create({
      account: acc.stripe_account_id, type: "account_onboarding",
      refresh_url: `${base()}/app/zahlungen/einstellungen?connect=erneut`, return_url: `${base()}/app/zahlungen/einstellungen?connect=zurueck`,
    });
    return { ok: true, url: link.url };
  } catch {
    return { ok: false, error: "payments.errors.stripe" };
  }
}

export async function refreshConnectAction(): Promise<Simple> {
  const { membership } = await managePayments();
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return { ok: false, error: "payments.errors.connectDisabled" };
  const service = createServiceClient();
  const { data: acc } = await service.from("payment_accounts").select("stripe_account_id").eq("organization_id", membership.organizationId).maybeSingle();
  if (!acc) return { ok: false, error: "payments.errors.connectNotReady" };
  try {
    const a = await stripe.accounts.retrieve(acc.stripe_account_id);
    await service.from("payment_accounts").update({ charges_enabled: !!a.charges_enabled, payouts_enabled: !!a.payouts_enabled, details_submitted: !!a.details_submitted })
      .eq("organization_id", membership.organizationId);
  } catch {
    return { ok: false, error: "payments.errors.stripe" };
  }
  revalidatePath("/app/zahlungen/einstellungen");
  return { ok: true };
}

/** Zahlungslink (Stripe Checkout als Direct Charge auf dem Konto des Coaches). Keine Coaching-Inhalte an Stripe. */
export async function createPaymentLinkAction(id: string): Promise<Simple> {
  const { membership } = await managePayments();
  if (!uuid.safeParse(id).success) return { ok: false, error: "errors.validation" };
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return { ok: false, error: "payments.errors.connectDisabled" };
  if (!rateLimit(`paylink:${membership.organizationId}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: p } = await supabase.from("coaching_payments").select("id, status, amount_cents, currency, invoice_number, client_id, stripe_checkout_session_id, checkout_expires_at").eq("id", id).eq("organization_id", membership.organizationId).maybeSingle();
  if (!p) return { ok: false, error: "errors.forbidden" };
  if (p.status !== "open") return { ok: false, error: "payments.errors.status" };
  const { data: acc } = await supabase.from("payment_accounts").select("stripe_account_id, charges_enabled").eq("organization_id", membership.organizationId).maybeSingle();
  if (!acc?.charges_enabled) return { ok: false, error: "payments.errors.connectNotReady" };
  const service = createServiceClient();
  const { data: fee } = await service.from("system_settings").select("value").eq("key", "payments.platform_fee_bps").maybeSingle();
  const feeBps = Math.max(0, Math.min(2000, Number(fee?.value ?? 0) || 0));
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ quantity: 1, price_data: { currency: p.currency.toLowerCase(), unit_amount: p.amount_cents, product_data: { name: p.invoice_number ? `Coaching – ${p.invoice_number}` : "Coaching" } } }],
      payment_intent_data: { ...(feeBps > 0 ? { application_fee_amount: Math.floor((p.amount_cents * feeBps) / 10000) } : {}), metadata: { coaching_payment_id: p.id } },
      metadata: { coaching_payment_id: p.id },
      client_reference_id: p.id,
      success_url: `${base()}/kunde/zahlungen?zahlung=erfolg`,
      cancel_url: `${base()}/kunde/zahlungen?zahlung=abgebrochen`,
    }, { stripeAccount: acc.stripe_account_id, idempotencyKey: `paylink-${p.id}-${p.stripe_checkout_session_id ?? "first"}` });
    await service.from("coaching_payments").update({
      stripe_checkout_session_id: session.id, checkout_url: session.url, checkout_expires_at: session.expires_at ? new Date(session.expires_at * 1000).toISOString() : null,
    }).eq("id", p.id).eq("organization_id", membership.organizationId);
    await supabase.rpc("log_event", { p_org: membership.organizationId, p_action: "payment.link_created", p_entity_type: "coaching_payment", p_entity_id: p.id });
  } catch {
    return { ok: false, error: "payments.errors.stripe" };
  }
  touch(p.id);
  return { ok: true };
}
