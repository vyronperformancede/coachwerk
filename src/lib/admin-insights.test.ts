import { describe, expect, it } from "vitest";
import {
  addMonths, aiCostCents, churnPct, cleanUtm, forecast, orgMonthlyCost, parseFunnelSource, smallBusinessAlert, smallBusinessStatus,
  stripeFeeCents, weeklyReportDue,
} from "./admin-insights";

describe("Kosten", () => {
  it("rechnet KI-Aufrufe mit Schätzpreisen und Standardwert", () => {
    expect(aiCostCents({ plan_draft: 2, summarize_checkins: 3, unbekannt: 1 })).toBe(2 * 9 + 3 * 1 + 2);
    expect(aiCostCents(null)).toBe(0);
  });
  it("Stripe-Gebühr nur bei Umsatz", () => {
    expect(stripeFeeCents(4999)).toBe(Math.round(4999 * 0.015 + 25));
    expect(stripeFeeCents(0)).toBe(0);
  });
  it("Marge wird negativ, wenn KI mehr kostet als das Abo einbringt", () => {
    const c = orgMonthlyCost({ mrrCents: 0, calls: { plan_draft: 10 }, days: 30 });
    expect(c.marginCents).toBe(-90);
    expect(c.negative).toBe(true);
    // 7 Tage werden auf 30 Tage hochgerechnet
    expect(orgMonthlyCost({ mrrCents: 12999, calls: { voice_checkin: 7 }, days: 7 }).aiCents).toBe(60);
  });
});

describe("Prognose", () => {
  it("schreibt Bestand mit Kündigungen und wachsenden Neukunden fort", () => {
    const f = forecast({ months: 3, startCoaches: 10, startSelf: 0, coachArpuCents: 5000, selfArpuCents: 800, newCoaches: 2, newCoachesGrowth: 1, newSelf: 10, newSelfGrowth: 0, churnCoachPct: 10, churnSelfPct: 0 }, "2027-01");
    expect(f.map((m) => m.month)).toEqual(["2027-01", "2027-02", "2027-03"]);
    // 10*0.9+2 = 11; 11*0.9+3 = 12.9; 12.9*0.9+4 = 15.61
    expect(f[0].mrrCents).toBe(11 * 5000 + 10 * 800);
    expect(f[2].coaches).toBe(16);
    expect(f[2].cumulativeCents).toBe(f[0].mrrCents + f[1].mrrCents + f[2].mrrCents);
  });
  it("begrenzt Monate und ungültige Werte", () => {
    expect(forecast({ months: 99, startCoaches: 0, startSelf: 0, coachArpuCents: 0, selfArpuCents: 0, newCoaches: 0, newCoachesGrowth: 0, newSelf: 0, newSelfGrowth: 0, churnCoachPct: NaN, churnSelfPct: 200 }, "2026-12")).toHaveLength(36);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
  });
  it("Kündigungsquote aus Verlauf, sonst Standard", () => {
    expect(churnPct([1, 1, 2, 0], 25, 4)).toBe(4);
    expect(churnPct([], 0, 4)).toBe(4);
  });
});

describe("Kleinunternehmer-Grenze", () => {
  const june = new Date(Date.UTC(2027, 5, 30));
  it("warnt ab 80 % von 25.000 € und rechnet bis Jahresende hoch", () => {
    const s = smallBusinessStatus(1_500_000, 200_000, { otherRevenueThisYearCents: 500_000 }, june);
    expect(s.totalThisYearCents).toBe(2_000_000);
    expect(s.nextYear).toBe("warn");
    expect(s.projectedNextYear).toBe("over");
    expect(s.currentYear).toBe("ok");
    expect(smallBusinessAlert(s)).toBe("warn");
  });
  it("Vorjahr über 25.000 € ist sofort kritisch", () => {
    const s = smallBusinessStatus(0, 0, { priorYearTotalCents: 3_000_000 }, june);
    expect(s.priorYearOver).toBe(true);
    expect(smallBusinessAlert(s)).toBe("over");
  });
  it("ohne Umsatz alles in Ordnung", () => {
    const s = smallBusinessStatus(0, 0, {}, june);
    expect(smallBusinessAlert(s)).toBe("ok");
    expect(s.priorYearOver).toBeNull();
  });
});

describe("Quellen", () => {
  it("bereinigt UTM-Werte wie die Datenbank", () => {
    expect(cleanUtm(" IG Story! ")).toBe("igstory");
    expect(cleanUtm("")).toBeNull();
    expect(cleanUtm(5)).toBeNull();
  });
  it("erkennt Werbelinks und bekannte Quellen", () => {
    expect(parseFunnelSource("utm:instagram")).toEqual({ kind: "utm", value: "instagram" });
    expect(parseFunnelSource("friend")).toEqual({ kind: "known", key: "friend" });
    expect(parseFunnelSource("quatsch")).toEqual({ kind: "known", key: "unknown" });
  });
});

describe("Wochenbericht", () => {
  it("ist montags ab 7 Uhr deutscher Zeit einmal fällig", () => {
    // Montag, 4. Januar 2027, 06:30 UTC = 07:30 MEZ
    expect(weeklyReportDue(new Date("2027-01-04T06:30:00Z"), null)).toBe("2027-01-04");
    expect(weeklyReportDue(new Date("2027-01-04T06:30:00Z"), "2027-01-04")).toBeNull();
    // 05:30 UTC = 06:30 MEZ: noch zu früh
    expect(weeklyReportDue(new Date("2027-01-04T05:30:00Z"), null)).toBeNull();
    // Dienstag
    expect(weeklyReportDue(new Date("2027-01-05T09:00:00Z"), null)).toBeNull();
  });
});
