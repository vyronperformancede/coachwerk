import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { APPROVED_STANDARD_PRICES, checkStripePrice, yearlySavingMonths, type StripePriceLike } from "./plan-pricing";

const price = (over: Partial<StripePriceLike> = {}): StripePriceLike => ({
  id: "price_x", active: true, livemode: false, currency: "eur", unit_amount: 1999, type: "recurring", billing_scheme: "per_unit",
  recurring: { interval: "month", interval_count: 1, usage_type: "licensed" }, ...over,
});
const month = { amountCents: 1999, currency: "EUR", interval: "month" as const };

describe("checkStripePrice", () => {
  it("akzeptiert exakt passenden Testpreis", () => {
    expect(checkStripePrice(month, price())).toEqual([]);
  });
  it("erkennt jede Abweichung, die den Checkout sperren muss", () => {
    expect(checkStripePrice(month, price({ unit_amount: 100 }))).toEqual(["amount"]);
    expect(checkStripePrice(month, price({ currency: "usd" }))).toEqual(["currency"]);
    expect(checkStripePrice(month, price({ active: false }))).toEqual(["inactive"]);
    expect(checkStripePrice(month, price({ livemode: true }))).toEqual(["livemode"]);
    expect(checkStripePrice(month, price({ livemode: true }), { allowLive: true })).toEqual([]);
    expect(checkStripePrice(month, price({ recurring: { interval: "year", interval_count: 1 } }))).toEqual(["interval"]);
    expect(checkStripePrice(month, price({ recurring: { interval: "month", interval_count: 12 } }))).toEqual(["interval_count"]);
    expect(checkStripePrice(month, price({ type: "one_time", recurring: null }))).toEqual(["not_recurring"]);
    expect(checkStripePrice(month, price({ recurring: { interval: "month", interval_count: 1, usage_type: "metered" } }))).toEqual(["scheme"]);
  });
  it("prüft den Jahrespreis gegen das Jahresintervall", () => {
    const year = { amountCents: 19990, currency: "EUR", interval: "year" as const };
    expect(checkStripePrice(year, price({ unit_amount: 19990, recurring: { interval: "year", interval_count: 1 } }))).toEqual([]);
    // Monatspreis mit Jahresbetrag (falsche Zuordnung) wird erkannt
    expect(checkStripePrice(year, price({ unit_amount: 19990 }))).toEqual(["interval"]);
  });
});

describe("yearlySavingMonths", () => {
  it("zehn Monatsraten ergeben zwei Monate Preisvorteil", () => {
    for (const p of Object.values(APPROVED_STANDARD_PRICES)) expect(yearlySavingMonths(p.month, p.year)).toBe(2);
  });
  it("kein Hinweis ohne glatten, positiven Vorteil", () => {
    expect(yearlySavingMonths(1999, 23988)).toBeNull();
    expect(yearlySavingMonths(1999, 20000)).toBeNull();
    expect(yearlySavingMonths(null, 19990)).toBeNull();
    expect(yearlySavingMonths(1999, null)).toBeNull();
  });
});

describe("freigegebene Standardpreise", () => {
  it("stimmen mit der Migration überein (Tarifauftrag 11.12.2026)", () => {
    const sql = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261211001800_standard_prices.sql"), "utf8");
    const found: Record<string, Record<string, number>> = {};
    for (const m of sql.matchAll(/\('(\w+)', '(month|year)'::public\.plan_interval, (\d+)\)/g)) (found[m[1]] ??= {})[m[2]] = Number(m[3]);
    expect(found).toEqual(APPROVED_STANDARD_PRICES);
    expect(APPROVED_STANDARD_PRICES).toEqual({
      starter: { month: 1999, year: 19990 },
      professional: { month: 4999, year: 49990 },
      business: { month: 12999, year: 129990 },
    });
  });
});
