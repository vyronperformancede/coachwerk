import { describe, expect, it } from "vitest";
import { applyNavOrder, isNavPath, moveItem } from "./nav-order";

const items = ["/app", "/app/kunden", "/app/training", "/app/ernaehrung", "/app/einstellungen"].map((href) => ({ href }));
const hrefs = (l: { href: string }[]) => l.map((i) => i.href);

describe("Menü-Reihenfolge", () => {
  it("ohne gespeicherte Reihenfolge bleibt der Standard", () => {
    expect(hrefs(applyNavOrder(items, null))).toEqual(hrefs(items));
    expect(hrefs(applyNavOrder(items, []))).toEqual(hrefs(items));
  });
  it("sortiert nach gespeicherter Reihenfolge und ignoriert unbekannte Pfade", () => {
    const order = ["/app/ernaehrung", "/app/gibtsnicht", "/app", "/app/kunden", "/app/training", "/app/einstellungen"];
    expect(hrefs(applyNavOrder(items, order))).toEqual(["/app/ernaehrung", "/app", "/app/kunden", "/app/training", "/app/einstellungen"]);
  });
  it("neue oder freigeschaltete Menüpunkte erscheinen hinter ihrem Standard-Vorgänger", () => {
    const order = ["/app/einstellungen", "/app/kunden", "/app"];
    expect(hrefs(applyNavOrder(items, order))).toEqual(["/app/einstellungen", "/app/kunden", "/app/training", "/app/ernaehrung", "/app"]);
    expect(hrefs(applyNavOrder(items, ["/app/training"]))).toEqual(["/app", "/app/kunden", "/app/training", "/app/ernaehrung", "/app/einstellungen"]);
  });
  it("behält zusätzliche Eigenschaften (z. B. Sperre) bei", () => {
    const locked = [{ href: "/app", x: 1 }, { href: "/app/automatisierungen", locked: true }];
    expect(applyNavOrder(locked, ["/app/automatisierungen", "/app"])[0]).toEqual({ href: "/app/automatisierungen", locked: true });
  });
  it("verschiebt Einträge und prüft Pfade", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(moveItem([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
    expect(isNavPath("/app/kunden/gruppen")).toBe(true);
    expect(isNavPath("/admin")).toBe(false);
    expect(isNavPath("/app/../x")).toBe(false);
  });
});
