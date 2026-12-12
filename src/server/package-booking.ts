import "server-only";
import { createHash, createHmac } from "node:crypto";
import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/server";
import { connectConfig, getStripe } from "@/lib/stripe";
import { publicEnv } from "@/lib/env";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { intlTag, type Locale } from "@/i18n/config";
import { formatMoney } from "@/i18n/format";
import { sendOutbox, smtpConfigured } from "@/server/email";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { stripeRecurring, subscriptionCancelAt } from "@/lib/package-booking";

/**
 * „Jetzt buchen“ auf der Coach-Website (Zahlung über das eigene Stripe-Konto des Coaches, Direct Charge).
 * Alle Funktionen hier laufen mit dem Systemclient und werden nur nach eigener Prüfung aufgerufen
 * (öffentliche Buchungsseite mit Validierung, signierter Connect-Webhook, Cookie-Geheimnis der Bestätigungsseite).
 * An Stripe gehen nur Paketname, Betrag und die E-Mail-Adresse für den Zahlungsbeleg – keine Coaching-Inhalte.
 */
type Db = ReturnType<typeof createServiceClient>;
const base = () => publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);

export const BOOKING_COOKIE_PREFIX = "aio_pb_";

/** Einladungs-Token einer Buchung: aus einem Servergeheimnis abgeleitet, damit Webhook und Bestätigungsseite denselben Link kennen, ohne ihn zu speichern. */
export function bookingInviteToken(bookingId: string): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY fehlt");
  return createHmac("sha256", key).update(`package-booking-invite:${bookingId}`).digest("base64url");
}
export const bookingInviteHash = (bookingId: string) => sha256(bookingInviteToken(bookingId));
export const hashSecret = sha256;

/** Heutiges Datum in der Zeitzone des Coaches (wie private.org_today in der Datenbank). */
export const bookingToday = (pkg: { timezone: string | null }) => dayInTz(new Date(requestTime()), pkg.timezone || "Europe/Berlin");

export type BookablePackage = {
  organization_id: string; org_name: string; legal_name: string | null; address_line1: string | null; postal_code: string | null; city: string | null;
  country: string | null; locale: string | null; timezone: string | null; stripe_account_id: string | null; platform_fee_bps: number | null;
  package: {
    id: string; name: string; description: string | null; billing: "one_time" | "monthly" | "quarterly" | "yearly"; price_cents: number; currency: string;
    duration_months: number | null; min_term_months: number; notice_days: number; auto_renew: boolean; renewal_months: number | null; services: string[];
    max_clients: number | null; template_body: string | null;
  };
};

/** Buchbares Paket einer veröffentlichten Website (null, wenn nicht buchbar oder Stripe Connect nicht aktiv). */
export async function loadBookablePackage(slug: string, packageId: string): Promise<BookablePackage | null> {
  if (!connectConfig().enabled) return null;
  const { data } = await createServiceClient().rpc("bookable_package", { p_slug: slug, p_package: packageId });
  return (data as BookablePackage | null) ?? null;
}

/** Stripe-Checkout für eine neu angelegte Buchung (Einmalzahlung oder Abo auf dem Konto des Coaches). */
export async function createBookingCheckout(bookingId: string, slug: string, pkg: BookablePackage, email: string, locale: Locale): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe || !pkg.stripe_account_id) return null;
  const db = createServiceClient();
  const p = pkg.package;
  const feeBps = Math.max(0, Math.min(2000, pkg.platform_fee_bps ?? 0));
  const recurring = stripeRecurring(p.billing);
  const metadata = { package_booking_id: bookingId };
  try {
    const session = await stripe.checkout.sessions.create({
      mode: recurring ? "subscription" : "payment",
      customer_email: email,
      ...(recurring ? {} : { customer_creation: "always" as const }),
      locale: locale === "tr" ? "tr" : locale === "en" ? "en" : "de",
      line_items: [{
        quantity: 1,
        price_data: { currency: p.currency.toLowerCase(), unit_amount: p.price_cents, product_data: { name: p.name.slice(0, 120) }, ...(recurring ? { recurring } : {}) },
      }],
      ...(recurring
        ? { subscription_data: { metadata, ...(feeBps > 0 ? { application_fee_percent: feeBps / 100 } : {}) } }
        : { payment_intent_data: { metadata, ...(feeBps > 0 ? { application_fee_amount: Math.floor((p.price_cents * feeBps) / 10000) } : {}) } }),
      metadata,
      client_reference_id: bookingId,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      success_url: `${base()}/coach/${slug}/buchung/${bookingId}`,
      cancel_url: `${base()}/coach/${slug}/buchen/${p.id}?abgebrochen=1`,
    }, { stripeAccount: pkg.stripe_account_id, idempotencyKey: `package-booking-${bookingId}` });
    await db.from("package_bookings").update({ stripe_checkout_session_id: session.id }).eq("id", bookingId);
    return session.url;
  } catch {
    await db.from("package_bookings").update({ status: "failed", error: "checkout_failed" }).eq("id", bookingId);
    return null;
  }
}

async function accountOf(db: Db, organizationId: string) {
  const { data } = await db.from("payment_accounts").select("stripe_account_id").eq("organization_id", organizationId).maybeSingle();
  return data?.stripe_account_id ?? null;
}

/** Zahlung (PaymentIntent) einer Abo-Rechnung auf dem Konto des Coaches ermitteln – für Erstattungen. */
async function invoicePaymentIntent(stripe: Stripe, invoiceId: string, account: string): Promise<string | null> {
  try {
    const list = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 3 }, { stripeAccount: account });
    for (const p of list.data) {
      const pi = p.payment?.payment_intent;
      if (pi) return idOf(pi);
    }
  } catch { /* optional */ }
  return null;
}

/**
 * Bezahlte Checkout-Session übernehmen: Kunde, Vertrag, Zahlung, Einladung anlegen (idempotent) und Bestätigungs-E-Mail senden.
 * Prüft Konto, Session-ID, Zahlstatus und Betrag gegen die gespeicherte Buchung.
 */
export async function provisionFromSession(session: Stripe.Checkout.Session, account: string | undefined): Promise<"processed" | "ignored"> {
  const bookingId = session.metadata?.package_booking_id;
  if (!bookingId || !account) return "ignored";
  if (session.payment_status !== "paid") return "ignored";
  const db = createServiceClient();
  const { data: b } = await db.from("package_bookings").select("id, organization_id, status, stripe_checkout_session_id").eq("id", bookingId).maybeSingle();
  if (!b || b.stripe_checkout_session_id !== session.id) return "ignored";
  if ((await accountOf(db, b.organization_id)) !== account) return "ignored";
  if (b.status === "provisioned") return "processed";
  const stripe = getStripe();
  const invoice = idOf(session.invoice);
  let intent = idOf(session.payment_intent);
  if (!intent && invoice && stripe) intent = await invoicePaymentIntent(stripe, invoice, account);
  const { data, error } = await db.rpc("provision_package_booking", {
    p_booking: b.id, p_session: session.id, p_subscription: idOf(session.subscription) ?? undefined, p_payment_intent: intent ?? undefined,
    p_invoice: invoice ?? undefined, p_amount_cents: session.amount_total ?? -1, p_invite_hash: bookingInviteHash(b.id),
  });
  if (error) {
    await db.from("package_bookings").update({ error: error.message.slice(0, 200) }).eq("id", b.id);
    throw new Error("provision_failed");
  }
  const r = data as { contract_id: string; already: boolean; invite: boolean; has_account?: boolean };
  if (!r.already) {
    await syncContractSubscription(r.contract_id);
    await emailBookingConfirmation(b.id, r.invite);
  }
  return "processed";
}

/** Bestätigungsseite: falls der Webhook noch nicht da war, Session direkt bei Stripe prüfen und übernehmen. */
export async function syncBookingFromStripe(bookingId: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return;
  const db = createServiceClient();
  const { data: b } = await db.from("package_bookings").select("organization_id, status, stripe_checkout_session_id").eq("id", bookingId).maybeSingle();
  if (!b || b.status !== "pending" || !b.stripe_checkout_session_id) return;
  const account = await accountOf(db, b.organization_id);
  if (!account) return;
  try {
    const session = await stripe.checkout.sessions.retrieve(b.stripe_checkout_session_id, {}, { stripeAccount: account });
    if (session.status === "expired") {
      await db.from("package_bookings").update({ status: "expired" }).eq("id", bookingId).eq("status", "pending");
      return;
    }
    await provisionFromSession(session, account);
  } catch { /* der Webhook übernimmt */ }
}

/** Abgelaufene Checkout-Session → Buchung als abgelaufen markieren. */
export async function expireBookingSession(session: Stripe.Checkout.Session, account: string | undefined): Promise<"processed" | "ignored"> {
  const bookingId = session.metadata?.package_booking_id;
  if (!bookingId || !account) return "ignored";
  const db = createServiceClient();
  const { data } = await db.from("package_bookings").update({ status: "expired" }).eq("id", bookingId).eq("status", "pending")
    .eq("stripe_checkout_session_id", session.id).select("id");
  return data?.length ? "processed" : "ignored";
}

/**
 * Folgezahlung eines gebuchten Abos (invoice.paid / invoice.payment_failed) als Zahlung beim Kunden verbuchen.
 * Die erste Rechnung legt bereits die Buchung an; sie wird über die Rechnungs-ID erkannt.
 */
export async function recordSubscriptionInvoice(invoice: Stripe.Invoice, account: string | undefined, paid: boolean): Promise<"processed" | "ignored"> {
  const sub = idOf(invoice.parent?.subscription_details?.subscription);
  if (!sub || !account || !invoice.id) return "ignored";
  const db = createServiceClient();
  const { data: c } = await db.from("coaching_contracts").select("id, organization_id, client_id, title, currency").eq("stripe_subscription_id", sub).maybeSingle();
  if (!c || (await accountOf(db, c.organization_id)) !== account) return "ignored";
  const { data: existing } = await db.from("coaching_payments").select("id, status").eq("stripe_invoice_id", invoice.id).maybeSingle();
  const stripe = getStripe();
  if (paid) {
    const intent = stripe ? await invoicePaymentIntent(stripe, invoice.id, account) : null;
    const values = { status: "paid" as const, method: "stripe" as const, paid_at: new Date((invoice.status_transitions?.paid_at ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
      stripe_payment_intent_id: intent };
    if (existing) {
      if (!["open", "failed"].includes(existing.status)) return "processed";
      await db.from("coaching_payments").update(values).eq("id", existing.id);
    } else {
      const period = invoice.lines?.data?.[0]?.period;
      await db.from("coaching_payments").insert({
        organization_id: c.organization_id, client_id: c.client_id, contract_id: c.id, description: c.title.slice(0, 200), amount_cents: invoice.amount_paid,
        currency: (invoice.currency ?? c.currency).toUpperCase(), due_date: new Date().toISOString().slice(0, 10),
        service_period_start: period?.start ? new Date(period.start * 1000).toISOString().slice(0, 10) : null,
        service_period_end: period?.end ? new Date(period.end * 1000 - 1000).toISOString().slice(0, 10) : null,
        stripe_invoice_id: invoice.id, ...values,
      });
    }
    await db.from("audit_logs").insert({ organization_id: c.organization_id, actor_id: null, action: "payment.paid_stripe", entity_type: "coaching_contract", entity_id: c.id });
    return "processed";
  }
  // Fehlgeschlagen: offene/fehlgeschlagene Forderung festhalten und das Team informieren (Stripe versucht es selbst erneut)
  if (existing) {
    if (existing.status === "open") await db.from("coaching_payments").update({ status: "failed" }).eq("id", existing.id);
  } else if ((invoice.amount_due ?? 0) > 0) {
    await db.from("coaching_payments").insert({
      organization_id: c.organization_id, client_id: c.client_id, contract_id: c.id, description: c.title.slice(0, 200), amount_cents: invoice.amount_due,
      currency: (invoice.currency ?? c.currency).toUpperCase(), due_date: new Date().toISOString().slice(0, 10), status: "failed", stripe_invoice_id: invoice.id,
    });
  }
  await db.rpc("notify_payment_failed", { p_contract: c.id });
  return "processed";
}

/**
 * Stripe-Abo eines online gebuchten Vertrags an den Vertragsstatus angleichen:
 * gekündigt → Ende zum Kündigungstermin, beendet → sofort beenden, befristet ohne Verlängerung → Ende zum Laufzeitende.
 */
export async function syncContractSubscription(contractId: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !connectConfig().enabled) return;
  const db = createServiceClient();
  const { data: c } = await db.from("coaching_contracts").select("organization_id, status, stripe_subscription_id, end_date, auto_renew, cancel_effective_date")
    .eq("id", contractId).maybeSingle();
  if (!c?.stripe_subscription_id) return;
  const account = await accountOf(db, c.organization_id);
  if (!account) return;
  const opts = { stripeAccount: account };
  try {
    if (["ended", "void"].includes(c.status)) {
      const s = await stripe.subscriptions.retrieve(c.stripe_subscription_id, {}, opts);
      if (s.status !== "canceled") await stripe.subscriptions.cancel(c.stripe_subscription_id, { prorate: false }, opts);
      return;
    }
    const cancelAt = subscriptionCancelAt(c);
    await stripe.subscriptions.update(c.stripe_subscription_id, { cancel_at: cancelAt ?? "", proration_behavior: "none" }, opts);
  } catch {
    await db.from("audit_logs").insert({ organization_id: c.organization_id, actor_id: null, action: "contract.stripe_sync_failed", entity_type: "contract", entity_id: contractId });
  }
}

/** Bestätigung an die buchende Person: Buchung, Betrag und Link zum Konto (Einladung) bzw. zum Login. */
async function emailBookingConfirmation(bookingId: string, withInvite: boolean): Promise<void> {
  if (!smtpConfigured()) return;
  const db = createServiceClient();
  const { data: b } = await db.from("package_bookings").select("organization_id, email, first_name, locale, package_name, amount_cents, currency, billing, organizations(name)")
    .eq("id", bookingId).maybeSingle();
  if (!b) return;
  const locale = (["de", "en", "tr"].includes(b.locale) ? b.locale : "de") as Locale;
  const t = createTranslator(messagesFor(locale));
  const organization = b.organizations?.name ?? "";
  const link = withInvite ? `${base()}/einladung/${bookingInviteToken(bookingId)}` : `${base()}/login?next=/kunde`;
  const body = t(withInvite ? "emails.booking.bodyInvite" : "emails.booking.bodyLogin", {
    name: b.first_name, organization, package: b.package_name,
    amount: `${formatMoney(b.amount_cents, locale, b.currency)} (${t(`contracts.billing.${b.billing}`)})`,
    link, date: new Date(Date.now() + 14 * 86_400_000).toLocaleDateString(intlTag(locale), { timeZone: "Europe/Berlin" }),
  });
  const { error } = await db.from("email_outbox").insert({
    organization_id: b.organization_id, to_email: b.email, locale, subject_key: "emails.booking.subject", subject_params: { organization }, body,
  });
  if (!error) await sendOutbox(10);
}
