"use server";

import { demoBlocked } from "@/server/demo";

import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import { getStripe, stripeConfig } from "@/lib/stripe";
import { getLocale } from "@/i18n/server";
import { publicEnv } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { pricesVisible, verifyStripePrice } from "@/server/plan-prices";
import { checkoutDiscountParams, isPromoRejection } from "@/server/promo";
import { isNativeAppRequest } from "@/server/native-app";

type UrlResult = { ok: true; url: string } | { ok: false; error: string };
const base = () => publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

/** Stripe-Kunde der Organisation holen oder anlegen. Metadaten enthalten nur die Organisations-ID. */
async function ensureCustomer(orgId: string, email: string | undefined): Promise<string> {
  const stripe = getStripe()!;
  const service = createServiceClient();
  const { data: existing } = await service.from("stripe_customers").select("stripe_customer_id").eq("organization_id", orgId).maybeSingle();
  if (existing) return existing.stripe_customer_id;
  const { data: org } = await service.from("organizations").select("name, legal_name").eq("id", orgId).single();
  const customer = await stripe.customers.create(
    { name: org?.legal_name || org?.name, email, metadata: { organization_id: orgId } },
    { idempotencyKey: `customer-${orgId}` },
  );
  await service.from("stripe_customers").upsert({ organization_id: orgId, stripe_customer_id: customer.id }, { onConflict: "organization_id", ignoreDuplicates: true });
  const { data: stored } = await service.from("stripe_customers").select("stripe_customer_id").eq("organization_id", orgId).single();
  return stored!.stripe_customer_id;
}

export async function startCheckoutAction(planKey: string, interval: string): Promise<UrlResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  if (await isNativeAppRequest()) return { ok: false, error: "nativeApp.billingUnavailable" };
  const { user, membership } = await requirePermission("billing.manage");
  const parsed = z.object({ plan: z.string().regex(/^[a-z0-9_]{2,40}$/), interval: z.enum(["month", "year"]) }).safeParse({ plan: planKey, interval });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`checkout:${membership.organizationId}`, 5, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "billing.errors.notConfigured" };
  const supabase = await createClient();
  const [{ data: prices }, { data: sub }] = await Promise.all([
    // Wirksamer Preis: Bestandskundenpreis > Einführungspreis (nur Erstabschluss) > Standardpreis
    supabase.rpc("checkout_price", { p_org: membership.organizationId, p_plan: parsed.data.plan, p_interval: parsed.data.interval }),
    supabase.from("subscriptions").select("status, stripe_subscription_id, manual_grant").eq("organization_id", membership.organizationId).maybeSingle(),
  ]);
  const price = prices?.[0];
  if (!price?.stripe_price_id || price.amount_cents == null || !(await pricesVisible())) return { ok: false, error: "billing.errors.priceMissing" };
  // Angezeigter Betrag, Intervall und Stripe-Preis müssen übereinstimmen – sonst bleibt der Checkout gesperrt
  const check = await verifyStripePrice(price.stripe_price_id, { amountCents: price.amount_cents, currency: price.currency, interval: parsed.data.interval });
  if (!check.ok) return { ok: false, error: check.issues.includes("unreachable") ? "billing.errors.stripe" : "billing.errors.priceMismatch" };
  // Schutz vor doppelten Abos: bestehendes Abo nur über das Kundenportal ändern
  // Bei manueller Freischaltung ist eine gespeicherte Stripe-ID ein altes Abo; laufende Abos fängt die Stripe-Prüfung unten ab
  if (sub?.stripe_subscription_id && !sub.manual_grant && !["canceled", "incomplete_expired"].includes(sub.status)) return { ok: false, error: "billing.errors.alreadySubscribed" };
  try {
    const customer = await ensureCustomer(membership.organizationId, user.email);
    // Bis der Webhook eintrifft, kennt die Datenbank ein gerade bezahltes Abo noch nicht. Deshalb zusätzlich
    // bei Stripe prüfen, ob für den Kunden schon ein laufendes Abo besteht.
    if (await hasLiveSubscription(customer)) return { ok: false, error: "billing.errors.alreadySubscribed" };
    // Ältere, noch offene Checkout-Sitzungen der Organisation schließen: sonst könnten zwei Sitzungen
    // nacheinander bezahlt werden und es entstünden zwei parallele Abos.
    await expireOpenCheckouts(customer);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: membership.organizationId,
      line_items: [{ price: price.stripe_price_id, quantity: 1 }],
      // Gutschein aus Link/Abo-Seite fest hinterlegt, sonst ggf. Codefeld der Stripe-Bezahlseite (Super-Admin-Schalter)
      ...(await checkoutDiscountParams("coach")),
      locale: await getLocale(),
      subscription_data: { metadata: { organization_id: membership.organizationId } },
      // Rechnungen an Unternehmen brauchen Name und Anschrift des Empfängers (§ 14 UStG); USt-IdNr. optional
      billing_address_collection: "required",
      tax_id_collection: { enabled: true },
      customer_update: { address: "auto", name: "auto" },
      success_url: `${base()}/app/einstellungen/abo?checkout=erfolg`,
      cancel_url: `${base()}/app/einstellungen/abo?checkout=abgebrochen`,
    });
    return session.url ? { ok: true, url: session.url } : { ok: false, error: "errors.generic" };
  } catch (e) {
    return { ok: false, error: isPromoRejection(e) ? "promo.errors.rejected" : "billing.errors.stripe" };
  }
}

export async function openPortalAction(): Promise<UrlResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  if (await isNativeAppRequest()) return { ok: false, error: "nativeApp.billingUnavailable" };
  const { membership } = await requirePermission("billing.manage");
  if (!rateLimit(`portal:${membership.organizationId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "billing.errors.notConfigured" };
  const supabase = await createClient();
  const { data } = await supabase.from("stripe_customers").select("stripe_customer_id").eq("organization_id", membership.organizationId).maybeSingle();
  if (!data) return { ok: false, error: "billing.errors.noCustomer" };
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: data.stripe_customer_id,
      return_url: `${base()}/app/einstellungen/abo`,
      configuration: stripeConfig().portalConfiguration,
      locale: await getLocale(),
    });
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, error: "billing.errors.stripe" };
  }
}

/**
 * Upgrade eines laufenden Stripe-Abos: Der Nutzer bestätigt den Wechsel im Stripe-Kundenportal
 * (Vorschau mit anteiliger Berechnung). Die Datenbank folgt erst über den Webhook.
 */
export async function upgradeSubscriptionAction(planKey: string, interval: string): Promise<UrlResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  if (await isNativeAppRequest()) return { ok: false, error: "nativeApp.billingUnavailable" };
  const { membership } = await requirePermission("billing.manage");
  const parsed = z.object({ plan: z.string().regex(/^[a-z0-9_]{2,40}$/), interval: z.enum(["month", "year"]) }).safeParse({ plan: planKey, interval });
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  if (!rateLimit(`upgrade:${membership.organizationId}`, 5, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "billing.errors.notConfigured" };
  const supabase = await createClient();
  const [{ data: prices }, { data: sub }, { data: customer }, { data: plans }] = await Promise.all([
    supabase.rpc("checkout_price", { p_org: membership.organizationId, p_plan: parsed.data.plan, p_interval: parsed.data.interval }),
    supabase.from("subscriptions").select("status, stripe_subscription_id, plan:subscription_plans(key, sort)").eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("stripe_customers").select("stripe_customer_id").eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("subscription_plans").select("key, sort, contact_sales").eq("key", parsed.data.plan).is("archived_at", null),
  ]);
  const target = plans?.[0];
  const price = prices?.[0];
  // Nur echte Upgrades oder ein Wechsel des Abrechnungszeitraums im selben Tarif; Herabstufungen und Kündigungen laufen über das Kundenportal
  const samePlan = !!sub?.plan && target?.key === sub.plan.key;
  if (!sub?.stripe_subscription_id || !customer || !target || target.contact_sales || !sub.plan || (target.sort <= sub.plan.sort && !samePlan)) return { ok: false, error: "billing.errors.noUpgrade" };
  if (["canceled", "incomplete_expired", "expired"].includes(sub.status)) return { ok: false, error: "billing.errors.noUpgrade" };
  if (!price?.stripe_price_id || price.amount_cents == null || !(await pricesVisible())) return { ok: false, error: "billing.errors.priceMissing" };
  const check = await verifyStripePrice(price.stripe_price_id, { amountCents: price.amount_cents, currency: price.currency, interval: parsed.data.interval });
  if (!check.ok) return { ok: false, error: check.issues.includes("unreachable") ? "billing.errors.stripe" : "billing.errors.priceMismatch" };
  try {
    const live = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
    const item = live.items.data[0];
    if (live.customer !== customer.stripe_customer_id || !item || ["canceled", "incomplete_expired"].includes(live.status)) return { ok: false, error: "billing.errors.noUpgrade" };
    if (samePlan && (item.price.recurring?.interval ?? null) === parsed.data.interval) return { ok: false, error: "billing.errors.noUpgrade" };
    const session = await stripe.billingPortal.sessions.create({
      customer: customer.stripe_customer_id,
      configuration: stripeConfig().portalConfiguration,
      locale: await getLocale(),
      return_url: `${base()}/app/einstellungen/abo`,
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: { subscription: live.id, items: [{ id: item.id, price: price.stripe_price_id, quantity: 1 }] },
        after_completion: { type: "redirect", redirect: { return_url: `${base()}/app/einstellungen/abo?upgrade=erfolg` } },
      },
    });
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, error: "billing.errors.noUpgrade" };
  }
}

async function hasLiveSubscription(customer: string) {
  const subs = await getStripe()!.subscriptions.list({ customer, status: "all", limit: 20 });
  return subs.data.some((s) => !["canceled", "incomplete_expired"].includes(s.status));
}

async function expireOpenCheckouts(customer: string) {
  const stripe = getStripe()!;
  const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 20 });
  for (const s of open.data) {
    if (s.mode !== "subscription") continue;
    try { await stripe.checkout.sessions.expire(s.id); } catch { /* bereits abgeschlossen oder abgelaufen */ }
  }
}

// ---------------------------------------------------------------------------
// Nutzer-Abos (Selbst-Tracker, persönlicher Bereich)
// ---------------------------------------------------------------------------

async function requirePersonal() {
  const ctx = await requireClient();
  if (ctx.membership.kind !== "personal") return null;
  return ctx;
}

/**
 * Checkout für Verbraucher. Voraussetzung: ausdrückliches Verlangen, dass die Leistung vor Ablauf der
 * Widerrufsfrist beginnt (§ 356 Abs. 4 / § 357a BGB). Abo im flexiblen Abrechnungsmodus (Pausieren bei Coach-Zuordnung).
 */
export async function startPersonalCheckoutAction(planKey: string, interval: string, waiver: boolean): Promise<UrlResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  if (await isNativeAppRequest()) return { ok: false, error: "nativeApp.billingUnavailable" };
  const ctx = await requirePersonal();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const parsed = z.object({ plan: z.string().regex(/^consumer_[a-z0-9_]{2,30}$/), interval: z.enum(["month", "year"]), waiver: z.literal(true) })
    .safeParse({ plan: planKey, interval, waiver });
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((i) => i.path[0] === "waiver") ? "consumerBilling.errors.waiver" : "errors.validation" };
  const orgId = ctx.membership.organizationId;
  if (!rateLimit(`checkout:${orgId}`, 5, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "billing.errors.notConfigured" };
  const supabase = await createClient();
  // Abo-Zeile des eigenen Bereichs (Kunden lesen subscriptions nicht per RLS; Bereich ist oben geprüft)
  const [{ data: prices }, { data: sub }] = await Promise.all([
    supabase.rpc("personal_checkout_price", { p_plan: parsed.data.plan, p_interval: parsed.data.interval }),
    createServiceClient().from("subscriptions").select("status, stripe_subscription_id").eq("organization_id", orgId).maybeSingle(),
  ]);
  const price = prices?.[0];
  if (!price?.stripe_price_id || price.amount_cents == null || !(await pricesVisible())) return { ok: false, error: "billing.errors.priceMissing" };
  const check = await verifyStripePrice(price.stripe_price_id, { amountCents: price.amount_cents, currency: price.currency, interval: parsed.data.interval });
  if (!check.ok) return { ok: false, error: check.issues.includes("unreachable") ? "billing.errors.stripe" : "billing.errors.priceMismatch" };
  if (sub?.stripe_subscription_id && !["canceled", "incomplete_expired"].includes(sub.status)) return { ok: false, error: "billing.errors.alreadySubscribed" };
  try {
    const customer = await ensureCustomer(orgId, ctx.user.email);
    if (await hasLiveSubscription(customer)) return { ok: false, error: "billing.errors.alreadySubscribed" };
    await expireOpenCheckouts(customer);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: orgId,
      line_items: [{ price: price.stripe_price_id, quantity: 1 }],
      ...(await checkoutDiscountParams("self")),
      locale: await getLocale(),
      // Nur Organisations-ID und der Nachweis des Verlangens (keine Gesundheits- oder Personendaten)
      subscription_data: {
        metadata: { organization_id: orgId, withdrawal_waiver: "accepted", withdrawal_waiver_at: new Date().toISOString() },
        billing_mode: { type: "flexible" },
      },
      billing_address_collection: "auto",
      customer_update: { address: "auto", name: "auto" },
      success_url: `${base()}/kunde/abo?checkout=erfolg`,
      cancel_url: `${base()}/kunde/abo?checkout=abgebrochen`,
    });
    return session.url ? { ok: true, url: session.url } : { ok: false, error: "errors.generic" };
  } catch (e) {
    return { ok: false, error: isPromoRejection(e) ? "promo.errors.rejected" : "billing.errors.stripe" };
  }
}

export async function openPersonalPortalAction(): Promise<UrlResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  if (await isNativeAppRequest()) return { ok: false, error: "nativeApp.billingUnavailable" };
  const ctx = await requirePersonal();
  if (!ctx) return { ok: false, error: "errors.forbidden" };
  const orgId = ctx.membership.organizationId;
  if (!rateLimit(`portal:${orgId}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "billing.errors.notConfigured" };
  // Stripe-Kunde des eigenen Bereichs (Kunden lesen stripe_customers nicht per RLS; Bereich ist oben geprüft)
  const { data } = await createServiceClient().from("stripe_customers").select("stripe_customer_id").eq("organization_id", orgId).maybeSingle();
  if (!data) return { ok: false, error: "billing.errors.noCustomer" };
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: data.stripe_customer_id,
      return_url: `${base()}/kunde/abo`,
      configuration: stripeConfig().consumerPortalConfiguration ?? stripeConfig().portalConfiguration,
      locale: await getLocale(),
    });
    return { ok: true, url: session.url };
  } catch {
    return { ok: false, error: "billing.errors.stripe" };
  }
}
