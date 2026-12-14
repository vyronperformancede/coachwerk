import { describe, expect, it } from "vitest";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { tr } from "@/i18n/messages/tr";
import { applyNavOrder } from "@/lib/nav-order";
import { bySection, coachNav, navGroups, navHelpKey, sectionOf } from "./nav-config";

const lookup = (dict: unknown, key: string) => key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);

describe("Coach-Menü: Gruppen und Kurzerklärungen", () => {
  it("jede Gruppe hat Einträge und höchstens 5 Hauptpunkte bleiben immer sichtbar", () => {
    for (const g of navGroups) expect(coachNav.some((i) => i.group === g)).toBe(true);
    expect(coachNav.filter((i) => !i.group).length).toBeLessThanOrEqual(5);
  });
  it("Standardreihenfolge ist bereits nach Abschnitten sortiert", () => {
    expect(bySection(coachNav).map((i) => i.href)).toEqual(coachNav.map((i) => i.href));
  });
  it("jeder Menüpunkt hat eine Kurzerklärung und jede Gruppe einen Namen in de/en/tr", () => {
    for (const dict of [de, en, tr]) {
      for (const item of coachNav) {
        const text = lookup(dict, navHelpKey(item.label));
        expect(typeof text, `${item.label}`).toBe("string");
        expect((text as string).length).toBeLessThanOrEqual(160);
      }
      for (const g of navGroups) expect(typeof lookup(dict, `navMenu.groups.${g}`)).toBe("string");
    }
  });
  it("persönliche Reihenfolge verschiebt Punkte nur innerhalb ihres Abschnitts", () => {
    // Alte, flache Reihenfolge (vor den Gruppen): Ernährung ganz oben
    const order = ["/app/ernaehrung", "/app/kunden", "/app"];
    const result = bySection(applyNavOrder(coachNav, order));
    const main = result.filter((i) => sectionOf(i) === "main").map((i) => i.href);
    expect(main[0]).toBe("/app/kunden");
    expect(main.indexOf("/app")).toBeGreaterThan(main.indexOf("/app/kunden"));
    const coaching = result.filter((i) => sectionOf(i) === "coaching").map((i) => i.href);
    expect(coaching[0]).toBe("/app/ernaehrung");
    expect(result.at(-1)!.href).toBe("/app/einstellungen");
  });
});
