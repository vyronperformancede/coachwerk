import { describe, expect, it } from "vitest";
import { addMonthsIso, buildCockpit, chargeDates, committedUntil, monthlyValue, type CockpitContract, type CockpitInput } from "./revenue-cockpit";

const TODAY = "2026-12-16";
const base: CockpitContract = {
  id: "c1", clientId: "k1", clientName: "Anna", packageId: "p1", title: "Coaching", status: "active", billing: "monthly",
  priceCents: 10000, currency: "EUR", startDate: "2026-06-01", endDate: null, minTermEnd: null, noticeDays: 30, trialDays: 0,
  autoRenew: false, renewalMonths: null, cancelEffectiveDate: null, sentAt: null,
};
const input = (over: Partial<CockpitInput> = {}): CockpitInput => ({
  today: TODAY, contracts: [base], payments: [], packages: [],
  clients: [{ id: "k1", name: "Anna", status: "active", risk: "low", since: "2026-06-01" }], ...over,
});

describe("Umsatz-Cockpit: Hilfsfunktionen", () => {
  it("Monatsende wird gekappt", () => {
    expect(addMonthsIso("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsIso("2027-01-15", 12)).toBe("2028-01-15");
  });
  it("monatlicher Gegenwert", () => {
    expect(monthlyValue({ billing: "quarterly", priceCents: 30000 })).toBe(10000);
    expect(monthlyValue({ billing: "yearly", priceCents: 120000 })).toBe(10000);
    expect(monthlyValue({ billing: "one_time", priceCents: 50000 })).toBe(0);
  });
  it("Abbuchungstermine im Takt, mit Ende und Probezeit", () => {
    expect(chargeDates(base, "2026-12-17", "2027-04-01")).toEqual(["2027-01-01", "2027-02-01", "2027-03-01"]);
    expect(chargeDates({ ...base, billing: "quarterly", startDate: "2026-11-10" }, "2026-12-17", "2027-06-01")).toEqual(["2027-02-10", "2027-05-10"]);
    expect(chargeDates({ ...base, cancelEffectiveDate: "2027-02-01" }, "2026-12-17", "2027-04-01")).toEqual(["2027-01-01"]);
    expect(chargeDates({ ...base, startDate: "2026-12-10", trialDays: 14 }, "2026-12-17", "2027-02-01")).toEqual(["2026-12-24", "2027-01-24"]);
  });
  it("sicher bis: Kündigungsfrist, Mindestlaufzeit, Verlängerungsperiode", () => {
    expect(committedUntil(base, TODAY)).toBe("2027-01-15");
    expect(committedUntil({ ...base, minTermEnd: "2027-05-31" }, TODAY)).toBe("2027-05-31");
    // Periode endet 01.01., Kündigung 30 Tage vorher nicht mehr möglich → verlängert um 6 Monate
    expect(committedUntil({ ...base, endDate: "2027-01-01", autoRenew: true, renewalMonths: 6 }, TODAY)).toBe("2027-07-01");
    expect(committedUntil({ ...base, endDate: "2027-03-01" }, TODAY)).toBe("2027-03-01");
  });
});

describe("Umsatz-Cockpit: Auswertung", () => {
  it("Ist-Umsatz, MRR und Prognose sicher/wahrscheinlich", () => {
    const r = buildCockpit(input({
      payments: [
        { clientId: "k1", clientName: "Anna", contractId: "c1", amountCents: 10000, refundedCents: 0, currency: "EUR", status: "paid", paidOn: "2026-12-01", dueDate: "2026-12-01" },
        { clientId: "k1", clientName: "Anna", contractId: "c1", amountCents: 10000, refundedCents: 2500, currency: "EUR", status: "partially_refunded", paidOn: "2026-11-02", dueDate: "2026-11-01" },
      ],
    }));
    expect(r.paidThisMonthCents).toBe(10000);
    expect(r.paidLastMonthCents).toBe(7500);
    expect(r.mrrCents).toBe(10000);
    expect(r.recurringClients).toBe(1);
    expect(r.history).toHaveLength(12);
    expect(r.history.at(-1)!.month).toBe("2026-12");
    expect(r.forecast.map((m) => m.month)).toEqual(["2027-01", "2027-02", "2027-03"]);
    // 01.01. liegt vor Ablauf der Kündigungsfrist (15.01.) → sicher, danach wahrscheinlich
    expect(r.forecast.map((m) => [m.securedCents, m.likelyCents])).toEqual([[10000, 0], [0, 10000], [0, 10000]]);
    expect(r.forecastTotalCents).toBe(30000);
    expect(r.forecastSecuredCents).toBe(10000);
  });

  it("hohes Abbruchrisiko: wahrscheinlicher Umsatz als gefährdet markiert und Hinweis", () => {
    const r = buildCockpit(input({ clients: [{ id: "k1", name: "Anna", status: "active", risk: "high", since: "2026-06-01" }] }));
    expect(r.forecast.map((m) => m.atRiskCents)).toEqual([0, 10000, 10000]);
    expect(r.hints.map((h) => h.kind)).toEqual(["atRisk"]);
  });

  it("Vertragsende und Kündigung: Verlängerungs- bzw. Rückgewinnungshinweis, nicht bei Folgevertrag", () => {
    const ending = { ...base, endDate: "2027-01-31" };
    expect(buildCockpit(input({ contracts: [ending] })).hints).toMatchObject([{ kind: "expiring", date: "2027-01-31", valueCents: 10000 }]);
    expect(buildCockpit(input({ contracts: [{ ...base, status: "cancelled", cancelEffectiveDate: "2027-01-01" }] })).hints[0].kind).toBe("cancelled");
    const follow = { ...base, id: "c2", status: "pending" as const, startDate: "2027-02-01", sentAt: "2026-12-15T10:00:00Z" };
    expect(buildCockpit(input({ contracts: [ending, follow] })).hints.map((h) => h.kind)).toEqual([]);
  });

  it("Upgrade-Vorschlag: engagierter Kunde, nächstes teureres Paket", () => {
    const packages = [
      { id: "p1", name: "Basis", billing: "monthly" as const, priceCents: 10000, currency: "EUR" },
      { id: "p2", name: "Premium", billing: "monthly" as const, priceCents: 19000, currency: "EUR" },
      { id: "p3", name: "Elite", billing: "quarterly" as const, priceCents: 90000, currency: "EUR" },
    ];
    expect(buildCockpit(input({ packages })).hints).toMatchObject([{ kind: "upgrade", packageName: "Premium", valueCents: 9000 }]);
    // zu kurz dabei oder mit Risiko: kein Vorschlag
    expect(buildCockpit(input({ packages, contracts: [{ ...base, startDate: "2026-11-01" }] })).hints).toEqual([]);
    expect(buildCockpit(input({ packages, clients: [{ id: "k1", name: "Anna", status: "active", risk: "medium", since: "2026-06-01" }] })).hints).toEqual([]);
  });

  it("überfällige Zahlungen, offenes Angebot, aktiver Kunde ohne Vertrag, Einzelzahlung in der Prognose", () => {
    const r = buildCockpit(input({
      contracts: [{ ...base, status: "pending", sentAt: "2026-12-01T09:00:00Z", startDate: "2027-01-01" }],
      clients: [
        { id: "k1", name: "Anna", status: "active", risk: null, since: "2026-06-01" },
        { id: "k2", name: "Ben", status: "active", risk: null, since: "2026-10-01" },
      ],
      payments: [
        { clientId: "k2", clientName: "Ben", contractId: null, amountCents: 4900, refundedCents: 0, currency: "EUR", status: "open", paidOn: null, dueDate: "2026-12-01" },
        { clientId: "k2", clientName: "Ben", contractId: null, amountCents: 15000, refundedCents: 0, currency: "EUR", status: "open", paidOn: null, dueDate: "2027-02-10" },
      ],
    }));
    expect(r.hints.map((h) => h.kind)).toEqual(["overdue", "pending", "noContract"]);
    expect(r.hints[0]).toMatchObject({ count: 1, valueCents: 4900 });
    expect(r.overdueCents).toBe(4900);
    expect(r.forecast[1].securedCents).toBe(15000);
    expect(r.mrrCents).toBe(0);
  });

  it("Fremdwährungen fließen nicht in Summen ein", () => {
    const r = buildCockpit(input({ contracts: [base, { ...base, id: "c9", currency: "USD", clientId: "k9" }, { ...base, id: "c8", clientId: "k8" }] }));
    expect(r.currency).toBe("EUR");
    expect(r.mrrCents).toBe(20000);
  });
});
