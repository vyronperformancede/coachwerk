#!/usr/bin/env node
// Ordnet den Standardpreisen aus public.plan_prices je einen aktiven, wiederkehrenden Stripe-Preis zu
// (nur Stripe-Testmodus). Idempotent: vorhandene passende Stripe-Objekte werden wiederverwendet, ein zweiter
// Lauf ändert nichts.
//
//   pnpm billing:stripe-sync           Stripe-Produkte/-Preise anlegen bzw. finden und Preis-IDs eintragen
//   pnpm billing:stripe-sync --check   nur prüfen (keine Änderungen), Exit-Code 1 bei Abweichung
//
// Benötigt STRIPE_SECRET_KEY (sk_test_/rk_test_), NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY.
// Quelle der Beträge ist ausschließlich die Datenbank (Migration 20261211001800 bzw. Super-Admin /admin/tarife).
// Stripe-Preise sind unveränderlich: ändert sich ein Betrag, wird ein neuer Stripe-Preis angelegt. Die bisherige
// Preis-ID bleibt als inaktiver Bestandspreis (plan_price_variants, kind = legacy) auflösbar, damit Webhooks
// bestehender Testabos weiterhin dem Tarif zugeordnet werden.
import { existsSync } from "node:fs";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { checkStripePrice } from "../src/lib/plan-pricing.ts";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const CHECK_ONLY = process.argv.includes("--check");
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
function fail(msg) { console.error(`✗ ${msg}`); process.exit(1); }
if (!/^(sk|rk)_test_/.test(KEY)) fail("STRIPE_SECRET_KEY muss ein Testschlüssel sein (sk_test_/rk_test_). Livemodus ist nicht freigegeben.");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) fail("NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY werden benötigt.");

const stripe = new Stripe(KEY, { maxNetworkRetries: 2 });
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const APP = "coachwerk";
const productName = (planName) => `A-I-1 ${planName}`;
const lookupKey = (plan, iv, cents, currency) => `${APP}_${plan}_${iv}_${currency.toLowerCase()}_${cents}`;

const { data: plans, error } = await db.from("subscription_plans")
  .select("id, key, name, contact_sales, plan_prices(id, interval, amount_cents, currency, stripe_price_id, is_active)")
  .is("archived_at", null).eq("contact_sales", false).order("sort");
if (error) fail(`Tarife nicht lesbar: ${error.message}`);

// Alle Coachwerk-Produkte der Sandbox (auch ältere Platzhalter wie „Coachwerk TEST Starter“)
const products = [];
for await (const p of stripe.products.list({ limit: 100 })) if (p.metadata?.app === APP) products.push(p);

async function ensureProduct(plan) {
  const found = products.find((p) => p.metadata.plan_key === plan.key && p.active) ?? products.find((p) => p.metadata.plan_key === plan.key);
  if (found) {
    const want = { name: productName(plan.name), active: true, metadata: { app: APP, plan_key: plan.key, test_only: "true" } };
    if (!CHECK_ONLY && (found.name !== want.name || !found.active)) return stripe.products.update(found.id, want);
    return found;
  }
  if (CHECK_ONLY) return null;
  const created = await stripe.products.create(
    { name: productName(plan.name), metadata: { app: APP, plan_key: plan.key, test_only: "true" } },
    { idempotencyKey: `${APP}-product-${plan.key}` },
  );
  products.push(created);
  return created;
}

const report = [];
let problems = 0;
for (const plan of plans ?? []) {
  const product = await ensureProduct(plan);
  for (const row of plan.plan_prices.filter((r) => r.is_active).sort((a, b) => a.interval.localeCompare(b.interval))) {
    const expected = { amountCents: row.amount_cents, currency: row.currency, interval: row.interval };
    if (row.amount_cents == null) { report.push({ plan: plan.key, interval: row.interval, soll: "–", stripe: "–", price: "–", result: "kein Betrag" }); continue; }
    let price = null;
    // 1. bereits eingetragene ID, falls sie passt
    if (row.stripe_price_id) {
      try { price = await stripe.prices.retrieve(row.stripe_price_id); } catch { price = null; }
      if (price && checkStripePrice(expected, price).length) price = null;
    }
    // 2. passender vorhandener Preis über lookup_key
    const lk = lookupKey(plan.key, row.interval, row.amount_cents, row.currency);
    if (!price) {
      const list = await stripe.prices.list({ lookup_keys: [lk], limit: 1 });
      price = list.data[0] ?? null;
      if (price && checkStripePrice(expected, price).length) price = null;
    }
    // 3. neu anlegen
    if (!price && !CHECK_ONLY && product) {
      price = await stripe.prices.create({
        product: product.id, currency: row.currency.toLowerCase(), unit_amount: row.amount_cents,
        recurring: { interval: row.interval, interval_count: 1 }, lookup_key: lk, transfer_lookup_key: true,
        metadata: { app: APP, plan_key: plan.key, interval: row.interval },
      }, { idempotencyKey: `${APP}-price-${lk}` });
    }
    const issues = price ? checkStripePrice(expected, price) : ["missing"];
    if (price && !issues.length && row.stripe_price_id !== price.id && !CHECK_ONLY) {
      const old = row.stripe_price_id;
      const { error: upErr } = await db.from("plan_prices").update({ stripe_price_id: price.id }).eq("id", row.id);
      if (upErr) fail(`plan_prices ${plan.key}/${row.interval}: ${upErr.message}`);
      if (old) await keepLegacy(plan.id, row.interval, old);
    }
    const linked = CHECK_ONLY ? row.stripe_price_id === price?.id : !!price;
    if (issues.length || !linked) problems++;
    report.push({
      plan: plan.key, interval: row.interval, soll: row.amount_cents, stripe: price?.unit_amount ?? "–",
      currency: price?.currency?.toUpperCase() ?? "–", livemode: price ? String(price.livemode) : "–",
      price: price?.id ?? "–", result: issues.length ? issues.join(",") : linked ? "OK" : "nicht zugeordnet",
    });
  }
}

/** Ältere Stripe-Preise der Coachwerk-Produkte bleiben für Webhooks bestehender Testabos auflösbar. */
async function keepLegacy(planId, interval, priceId) {
  const { data: exists } = await db.from("plan_price_variants").select("id").eq("stripe_price_id", priceId).maybeSingle();
  if (exists) return;
  const { data: std } = await db.from("plan_prices").select("id").eq("stripe_price_id", priceId).maybeSingle();
  if (std) return;
  const p = await stripe.prices.retrieve(priceId).catch(() => null);
  if (!p || !p.recurring) return;
  const { error: insErr } = await db.from("plan_price_variants").insert({
    plan_id: planId, interval, kind: "legacy", label: "Historischer Testpreis", amount_cents: p.unit_amount, currency: p.currency.toUpperCase(),
    stripe_price_id: p.id, is_active: false, note: "Ältere Stripe-Testpreis-ID, nur für bestehende Testabos und deren Webhooks.",
  });
  if (insErr) fail(`Bestandspreis ${priceId}: ${insErr.message}`);
  console.log(`  Bestandspreis ${priceId} (${p.unit_amount} ${p.currency}/${p.recurring.interval}) bleibt auflösbar.`);
}

if (!CHECK_ONLY) {
  // Platzhalter- und ältere Preise aller Coachwerk-Produkte auflösbar halten
  const { data: std } = await db.from("plan_prices").select("stripe_price_id");
  const current = new Set((std ?? []).map((r) => r.stripe_price_id).filter(Boolean));
  for (const product of products) {
    const plan = (plans ?? []).find((p) => p.key === product.metadata.plan_key);
    if (!plan) continue;
    for await (const p of stripe.prices.list({ product: product.id, limit: 100 })) {
      if (!p.recurring || current.has(p.id) || !["month", "year"].includes(p.recurring.interval)) continue;
      await keepLegacy(plan.id, p.recurring.interval, p.id);
    }
  }
}

console.table(report);
if (problems) fail(`${problems} Preis(e) ohne passende Stripe-Zuordnung – der Checkout bleibt für diese Kombination(en) gesperrt.`);
console.log(CHECK_ONLY ? "✓ Alle Standardpreise passen zu ihren Stripe-Testpreisen." : "✓ Stripe-Testpreise zugeordnet.");
