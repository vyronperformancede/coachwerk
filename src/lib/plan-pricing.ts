/**
 * Abgleich zwischen dem in der Datenbank gepflegten Tarifpreis (Quelle für Preisseite, Kundenkonto und
 * Super-Admin) und dem Stripe-Preis, der im Checkout verwendet wird. Reine Funktionen, ohne Netzwerkzugriff.
 */

export type PlanInterval = "month" | "year";

export interface ExpectedPrice {
  amountCents: number;
  currency: string;
  interval: PlanInterval;
}

/** Minimale Sicht auf ein Stripe-Price-Objekt (nur die geprüften Felder). */
export interface StripePriceLike {
  id: string;
  active: boolean;
  livemode: boolean;
  currency: string;
  unit_amount: number | null;
  type: string;
  billing_scheme?: string | null;
  recurring: { interval: string; interval_count: number; usage_type?: string | null } | null;
}

export type PriceIssue = "inactive" | "livemode" | "currency" | "amount" | "not_recurring" | "interval" | "interval_count" | "scheme";

/**
 * Prüft, ob ein Stripe-Preis exakt zum gepflegten Tarifpreis passt. Jede Abweichung sperrt den Checkout.
 * Live-Preise gelten nur als zulässig, wenn der Livemodus ausdrücklich freigegeben ist.
 */
export function checkStripePrice(expected: ExpectedPrice, price: StripePriceLike, opts: { allowLive?: boolean } = {}): PriceIssue[] {
  const issues: PriceIssue[] = [];
  if (!price.active) issues.push("inactive");
  if (price.livemode && !opts.allowLive) issues.push("livemode");
  if (price.currency.toUpperCase() !== expected.currency.toUpperCase()) issues.push("currency");
  if (price.unit_amount !== expected.amountCents) issues.push("amount");
  if (price.billing_scheme && price.billing_scheme !== "per_unit") issues.push("scheme");
  if (price.type !== "recurring" || !price.recurring) {
    issues.push("not_recurring");
  } else {
    if (price.recurring.interval !== expected.interval) issues.push("interval");
    if (price.recurring.interval_count !== 1) issues.push("interval_count");
    if (price.recurring.usage_type && price.recurring.usage_type !== "licensed") issues.push("scheme");
  }
  return issues;
}

/**
 * Preisvorteil des Jahresabos in ganzen Monaten gegenüber zwölf Monatsraten (z. B. 10 Monatsraten → 2).
 * Nur bei einem glatten, positiven Vorteil; sonst null (dann wird kein Hinweis angezeigt).
 */
export function yearlySavingMonths(monthCents: number | null | undefined, yearCents: number | null | undefined): number | null {
  if (!monthCents || yearCents == null || monthCents <= 0) return null;
  const saved = (12 * monthCents - yearCents) / monthCents;
  return Number.isInteger(saved) && saved > 0 ? saved : null;
}

/**
 * Freigegebene Standardpreise (Tarifauftrag vom 11.12.2026). Die Datenbank ist die Laufzeitquelle; diese Liste dient
 * nur Prüfungen (Regressionstest, Stripe-Abgleich) und muss mit der Migration 20261211001800 übereinstimmen.
 */
export const APPROVED_STANDARD_PRICES: Readonly<Record<"starter" | "professional" | "business", Record<PlanInterval, number>>> = {
  starter: { month: 1999, year: 19990 },
  professional: { month: 4999, year: 49990 },
  business: { month: 12999, year: 129990 },
};
