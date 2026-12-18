import { describe, expect, it } from "vitest";
import { caffeineAt, caffeineCutoff, productDuel, proteinDistribution, proteinTopUp } from "./plus";

const H = 3_600_000;

describe("productDuel", () => {
  const skyr = { name: "Skyr", per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 }, amount: 150 };
  const pudding = { name: "Pudding", per100: { kcal: 110, protein: 3, carbs: 17, fat: 3 }, amount: 150 };
  it("rechnet auf die Menge um und kürt Sieger", () => {
    const r = productDuel(skyr, pudding, { kcal: 200, protein: 30, carbs: 5, fat: 2 });
    expect(r.a).toEqual({ kcal: 95, protein: 16.5, carbs: 6, fat: 0.3 });
    expect(r.protein).toBe("a");
    expect(r.lighter).toBe("a");
    expect(r.fit).toBe("a");
  });
  it("ohne Restmakros gibt es keinen Passt-besser-Sieger", () => {
    expect(productDuel(skyr, pudding, null).fit).toBeNull();
  });
  it("fast gleiche Werte ergeben unentschieden", () => {
    expect(productDuel(skyr, { ...skyr, name: "Skyr 2" }, null).protein).toBeNull();
  });
});

describe("proteinDistribution", () => {
  it("findet die schwächste Hauptmahlzeit und ergänzt fehlende", () => {
    const d = proteinDistribution([{ slot: "breakfast", protein: 8 }, { slot: "lunch", protein: 35 }, { slot: "snack", protein: 12 }]);
    expect(d.slots.map((s) => s.slot)).toEqual(["breakfast", "snack", "lunch", "dinner"]);
    expect(d.weakest).toBe("dinner");
    expect(d.total).toBe(55);
    expect(d.slots.find((s) => s.slot === "lunch")?.status).toBe("ok");
  });
  it("markiert sehr eiweißreiche Mahlzeiten", () => {
    expect(proteinDistribution([{ slot: "dinner", protein: 70 }]).slots.find((s) => s.slot === "dinner")?.status).toBe("high");
  });
  it("berechnet Nachfüll-Mengen", () => {
    expect(proteinTopUp(17, { per100: { kcal: 63, protein: 11, carbs: 4, fat: 0 } })).toEqual({ amount: 150, protein: 17, kcal: 95 });
    expect(proteinTopUp(0, { per100: { kcal: 63, protein: 11, carbs: 4, fat: 0 } })).toBeNull();
  });
});

describe("Koffein", () => {
  const t0 = Date.UTC(2026, 11, 18, 7, 0);
  it("halbiert sich alle 5 Stunden", () => {
    expect(caffeineAt([{ at: t0, mg: 200 }], t0 + 5 * H)).toBe(100);
    expect(caffeineAt([{ at: t0, mg: 200 }], t0 - H)).toBe(0);
  });
  it("berechnet den spätesten Kaffee für die Nacht", () => {
    const bed = t0 + 16 * H; // 23 Uhr
    const cut = caffeineCutoff([], bed, 100, 50)!;
    expect((bed - cut) / H).toBeCloseTo(5, 5);
    expect(caffeineCutoff([{ at: bed - H, mg: 200 }], bed)).toBeNull();
  });
});
