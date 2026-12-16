import { describe, expect, it } from "vitest";
import {
  buildMealPrep, buildShoppingItems, dayTypeCounts, formatAmount, groupByCategory, periodDates, portionHint, shopCategory,
  shoppingStateSchema, type ShopFood, type ShopPlanDay,
} from "./shopping";

const food = (id: string, name: string, extra: Partial<ShopFood> = {}): ShopFood => ({ id, name, unit: "g", category: shopCategory(name), ...extra });
const oats = food("00000000-0000-4000-8000-000000000001", "Haferflocken");
const chicken = food("00000000-0000-4000-8000-000000000002", "Hähnchenbrust (roh)");
const rice = food("00000000-0000-4000-8000-000000000003", "Reis (roh)");
const egg = food("00000000-0000-4000-8000-000000000004", "Ei (Hühnerei)", { portion: { label: "1 Stück", g: 60 } });
const pasta = food("00000000-0000-4000-8000-000000000005", "Nudeln (roh)");

// Trainingstage Mo/Mi/Fr, Ruhetage Di/Do/Sa/So
const plan: ShopPlanDay[] = [
  { key: "t", name: "Trainingstag", weekdays: [0, 2, 4], meals: [
    { key: "b", name: "", slot: "breakfast", items: [{ food: oats, amount: 80, alternative_group: null }, { food: egg, amount: 120, alternative_group: null }] },
    { key: "l", name: "Mittagessen", items: [
      { food: chicken, amount: 150, alternative_group: null },
      { food: rice, amount: 70, alternative_group: 1 },
      { food: pasta, amount: 70, alternative_group: 1 },
    ] },
  ] },
  { key: "r", name: "Ruhetag", weekdays: [1, 3, 5, 6], meals: [
    { key: "b2", name: "", slot: "breakfast", items: [{ food: oats, amount: 80, alternative_group: null }, { food: egg, amount: 120, alternative_group: null }] },
    { key: "d", name: "Abendessen", items: [{ recipe: { name: "Chili", servings: 4, ingredients: [{ amount: 400, food: food("00000000-0000-4000-8000-000000000006", "Rinderhackfleisch (roh)") }] }, amount: 1, alternative_group: null }] },
  ] },
];

describe("Abteilungen", () => {
  it("ordnet typische Lebensmittel in DE/EN/TR richtig ein", () => {
    expect(shopCategory("Haferflocken")).toBe("grains");
    expect(shopCategory("Hähnchenbrust (roh)")).toBe("meat");
    expect(shopCategory("Ei (Hühnerei)")).toBe("dairy");
    expect(shopCategory("Eiweißpulver Vanille")).toBe("supplements");
    expect(shopCategory("Reiswaffeln")).toBe("grains");
    expect(shopCategory("Erdnussbutter")).toBe("nuts");
    expect(shopCategory("Nuss-Nougat-Creme")).toBe("sweets");
    expect(shopCategory("Haferdrink ungesüßt")).toBe("dairy");
    expect(shopCategory("Olivenöl")).toBe("oils");
    expect(shopCategory("Erbsen (tiefgefroren)")).toBe("frozen");
    expect(shopCategory("Brokkoli")).toBe("produce");
    expect(shopCategory("Lachs (roh)")).toBe("fish");
    expect(shopCategory("Vollkornbrot")).toBe("bakery");
    expect(shopCategory("Butter")).toBe("dairy");
    expect(shopCategory("Banana")).toBe("produce");
    expect(shopCategory("Chicken breast")).toBe("meat");
    expect(shopCategory("Yulaf ezmesi")).toBe("grains");
    expect(shopCategory("Tavuk göğsü")).toBe("meat");
    expect(shopCategory("Süzme yoğurt")).toBe("dairy");
    expect(shopCategory("Unbekanntes Ding")).toBe("other");
    expect(shopCategory("Unbekanntes Ding", "bls", "F123")).toBe("produce");
  });
});

describe("Zeitraum und Mengen", () => {
  it("zählt Tagestypen je Wochentag im Zeitraum", () => {
    const week = dayTypeCounts(plan, periodDates("2026-12-14", 7)); // Montag
    expect(week.get("t")).toBe(3);
    expect(week.get("r")).toBe(4);
    const half = dayTypeCounts(plan, periodDates("2026-12-14", 3)); // Mo, Di, Mi
    expect(half.get("t")).toBe(2);
    expect(half.get("r")).toBe(1);
  });

  it("ohne Wochentage gilt der erste Tagestyp jeden Tag", () => {
    const counts = dayTypeCounts([{ ...plan[0], weekdays: [] }, { ...plan[1], weekdays: [] }], periodDates("2026-12-14", 5));
    expect(counts.get("t")).toBe(5);
    expect(counts.get("r")).toBeUndefined();
  });

  it("summiert Wochenmengen, löst Rezepte auf und zählt bei Alternativen nur die erste", () => {
    const items = buildShoppingItems(plan, dayTypeCounts(plan, periodDates("2026-12-14", 7)), 1);
    const by = Object.fromEntries(items.map((i) => [i.name, i]));
    expect(by["Haferflocken"].amount).toBe(560);
    expect(by["Hähnchenbrust (roh)"].amount).toBe(450);
    expect(by["Reis (roh)"].amount).toBe(210);
    expect(by["Nudeln (roh)"]).toBeUndefined();
    expect(by["Rinderhackfleisch (roh)"].amount).toBe(400); // 4 Ruhetage × 1 von 4 Portionen × 400 g
    expect(by["Ei (Hühnerei)"].portionHint).toEqual({ count: 14, label: "1 Stück" });
  });

  it("multipliziert mit der Personenzahl", () => {
    const items = buildShoppingItems(plan, dayTypeCounts(plan, periodDates("2026-12-14", 7)), 2);
    expect(items.find((i) => i.name === "Haferflocken")!.amount).toBe(1120);
  });

  it("gruppiert in Supermarkt-Reihenfolge", () => {
    const items = buildShoppingItems(plan, dayTypeCounts(plan, periodDates("2026-12-14", 7)), 1);
    expect(groupByCategory(items).map((g) => g.category)).toEqual(["grains", "dairy", "meat"]);
  });
});

describe("Meal-Prep", () => {
  it("eine Box pro Mahlzeit und Tag, gleiche Mahlzeiten zusammengefasst", () => {
    const prep = buildMealPrep(plan, dayTypeCounts(plan, periodDates("2026-12-14", 4)), 1); // Mo–Do: 2 Training, 2 Ruhe
    const breakfast = prep.find((m) => m.slot === "breakfast")!;
    expect(breakfast.boxes).toBe(4);
    expect(breakfast.dayName).toBe("");
    expect(breakfast.components.find((c) => c.name === "Haferflocken")).toMatchObject({ perBox: 80, total: 320 });
    const lunch = prep.find((m) => m.meal === "Mittagessen")!;
    expect(lunch).toMatchObject({ boxes: 2, dayName: "Trainingstag" });
    expect(lunch.components.map((c) => c.name)).toEqual(["Hähnchenbrust (roh)", "Reis (roh)"]);
    const dinner = prep.find((m) => m.meal === "Abendessen")!;
    expect(dinner.components[0]).toMatchObject({ recipe: true, unit: "serving", perBox: 1, total: 2 });
  });
});

describe("Hilfsfunktionen", () => {
  it("formatiert Mengen", () => {
    expect(formatAmount(560, "g", "de")).toBe("560 g");
    expect(formatAmount(1250, "g", "de")).toBe("1,25 kg");
    expect(formatAmount(2000, "ml", "en")).toBe("2 l");
    expect(formatAmount(7.5, "g", "de")).toBe("7,5 g");
  });
  it("Stückzahl nur ab einem Stück", () => {
    expect(portionHint(30, { label: "1 Stück", g: 60 })).toBeNull();
    expect(portionHint(90, { label: "1 Stück", g: 60 })).toEqual({ count: 1.5, label: "1 Stück" });
    expect(portionHint(100, { label: " ", g: 60 })).toBeNull();
  });
  it("prüft den gespeicherten Zustand", () => {
    const ok = { period_start: "2026-12-14", period_days: 7, people: 2, checked: [oats.id, "x:00000000-0000-4000-8000-000000000009"], extras: [{ id: "00000000-0000-4000-8000-000000000009", name: "Spülmittel" }] };
    expect(shoppingStateSchema.safeParse(ok).success).toBe(true);
    expect(shoppingStateSchema.safeParse({ ...ok, people: 9 }).success).toBe(false);
    expect(shoppingStateSchema.safeParse({ ...ok, period_days: 15 }).success).toBe(false);
    expect(shoppingStateSchema.safeParse({ ...ok, checked: ["<script>"] }).success).toBe(false);
    expect(shoppingStateSchema.safeParse({ ...ok, extras: [{ id: "x", name: "a" }] }).success).toBe(false);
  });
});
