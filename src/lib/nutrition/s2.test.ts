import { describe, expect, it } from "vitest";
import { centsPer20gProtein, hhmm, parseHhmm, trainingWindow } from "./s2";

describe("Protein-Preis", () => {
  it("rechnet Cent je 20 g Eiweiß", () => {
    expect(centsPer20gProtein(199, 500, 10)).toBe(79.6); // Skyr 500 g, 10 g/100 g, 1,99 €
    expect(centsPer20gProtein(2999, 1000, 80)).toBe(75); // Whey
    expect(centsPer20gProtein(0, 500, 10)).toBeNull();
    expect(centsPer20gProtein(100, 500, 0)).toBeNull();
  });
});

describe("Essen rund ums Training", () => {
  it("Fenster und Mengen nach Gewicht", () => {
    const w = trainingWindow(18 * 60 + 30, 60, 80);
    expect(hhmm(w.pre.from)).toBe("15:30");
    expect(hhmm(w.snack.to)).toBe("18:00");
    expect(hhmm(w.post.to)).toBe("21:30");
    expect(w.pre).toMatchObject({ protein_g: 25, carbs_g: 80 });
    expect(w.post).toMatchObject({ protein_g: 25, carbs_g: 65 });
    expect(trainingWindow(7 * 60, 45, null).snack.carbs_g).toBe(25);
    expect(hhmm(-30)).toBe("23:30");
    expect(parseHhmm("06:45")).toBe(405);
  });
});
