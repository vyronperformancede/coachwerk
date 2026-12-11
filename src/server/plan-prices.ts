import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getStripe, stripeConfig } from "@/lib/stripe";
import { checkStripePrice, type ExpectedPrice, type PriceIssue } from "@/lib/plan-pricing";

/**
 * Preise werden im Produktivbetrieb erst angezeigt und buchbar, wenn der Betreiber sie im Super-Admin-Bereich
 * veröffentlicht hat (`billing.prices_published`). Vorschau-Deployments und lokale Umgebungen zeigen sie immer,
 * damit die Freigabe vorab geprüft werden kann.
 */
export const pricesVisible = cache(async (): Promise<boolean> => {
  if (process.env.VERCEL_ENV !== "production") return true;
  const supabase = await createClient();
  const { data } = await supabase.rpc("billing_prices_published");
  return data === true;
});

export interface StripePriceFacts { amountCents: number | null; currency: string; interval: string | null; livemode: boolean }
export type StripePriceCheck =
  | { ok: true; stripe: StripePriceFacts }
  | { ok: false; issues: (PriceIssue | "missing" | "unreachable")[]; stripe?: StripePriceFacts };

const TTL = 60_000;
const memo = new Map<string, { at: number; result: StripePriceCheck }>();

/**
 * Prüft gegen Stripe, ob die Preis-ID exakt zu Betrag, Währung und Intervall passt. Ergebnisse werden kurz
 * zwischengespeichert. Eine fehlende oder abweichende Preis-ID sperrt den Checkout der betroffenen Kombination.
 */
export async function verifyStripePrice(priceId: string | null | undefined, expected: ExpectedPrice): Promise<StripePriceCheck> {
  if (!priceId) return { ok: false, issues: ["missing"] };
  const stripe = getStripe();
  if (!stripe) return { ok: false, issues: ["unreachable"] };
  const key = `${priceId}:${expected.amountCents}:${expected.currency}:${expected.interval}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.result;
  let result: StripePriceCheck;
  try {
    const price = await stripe.prices.retrieve(priceId);
    const issues = checkStripePrice(expected, price, { allowLive: stripeConfig().allowLive });
    const stripeFacts = { amountCents: price.unit_amount, currency: price.currency.toUpperCase(), interval: price.recurring?.interval ?? null, livemode: price.livemode };
    result = issues.length ? { ok: false, issues, stripe: stripeFacts } : { ok: true, stripe: stripeFacts };
  } catch (e) {
    const missing = (e as { code?: string }).code === "resource_missing";
    result = { ok: false, issues: [missing ? "missing" : "unreachable"] };
    if (!missing) return result; // Netzwerkfehler nicht zwischenspeichern
  }
  memo.set(key, { at: Date.now(), result });
  return result;
}
