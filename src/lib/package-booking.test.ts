import { describe, expect, it } from "vitest";
import { stripeRecurring, subscriptionCancelAt } from "./package-booking";

describe("stripeRecurring", () => {
  it("bildet Zahlungsweisen auf Stripe-Intervalle ab", () => {
    expect(stripeRecurring("one_time")).toBeNull();
    expect(stripeRecurring("monthly")).toEqual({ interval: "month", interval_count: 1 });
    expect(stripeRecurring("quarterly")).toEqual({ interval: "month", interval_count: 3 });
    expect(stripeRecurring("yearly")).toEqual({ interval: "year", interval_count: 1 });
  });
});

describe("subscriptionCancelAt", () => {
  const end = (d: string) => Math.floor(Date.parse(`${d}T23:59:59Z`) / 1000);
  it("gekündigt: Ende am Kündigungstermin", () => {
    expect(subscriptionCancelAt({ status: "cancelled", end_date: null, auto_renew: false, cancel_effective_date: "2027-03-31" })).toBe(end("2027-03-31"));
  });
  it("befristet ohne Verlängerung: Ende zum Laufzeitende", () => {
    expect(subscriptionCancelAt({ status: "active", end_date: "2027-06-12", auto_renew: false, cancel_effective_date: null })).toBe(end("2027-06-12"));
  });
  it("unbefristet oder mit automatischer Verlängerung: läuft weiter", () => {
    expect(subscriptionCancelAt({ status: "active", end_date: null, auto_renew: false, cancel_effective_date: null })).toBeNull();
    expect(subscriptionCancelAt({ status: "active", end_date: "2027-06-12", auto_renew: true, cancel_effective_date: null })).toBeNull();
  });
});
