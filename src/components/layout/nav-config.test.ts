import { describe, expect, it } from "vitest";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { tr } from "@/i18n/messages/tr";
import { applyNavOrder } from "@/lib/nav-order";
import { bySection, clientNav, clientNavGroups, coachNav, groupOrderFrom, groupToken, groupsIn, navGroups, navHelpKey, sectionOf } from "./nav-config";
import { isClientNavPath, isNavPath } from "@/lib/nav-order";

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
  it("Gruppen lassen sich verschieben; Platzhalter-Pfade passen zum gespeicherten Format", () => {
    for (const g of navGroups) expect(isNavPath(groupToken(g))).toBe(true);
    expect(groupOrderFrom(null)).toEqual([...navGroups]);
    const order = [groupToken("sales"), "/app", groupToken("admin"), groupToken("sales"), "/app/menue-gruppe/gibtsnicht"];
    const groups = groupOrderFrom(order);
    expect(groups).toEqual(["sales", "admin", "coaching", "content", "insights"]);
    const result = bySection(applyNavOrder(coachNav, order), groups);
    expect(groupsIn(result)).toEqual(groups);
    expect(sectionOf(result[0])).toBe("main");
    expect(result.at(-1)!.href).toBe("/app/einstellungen");
  });
});

describe("Kunden-App-Menü: Gruppen, Kurzerklärungen und Reihenfolge", () => {
  it("jede Gruppe hat Einträge, Hauptpunkte sind die untere Leiste, Einstellungen unten", () => {
    for (const g of clientNavGroups) expect(clientNav.some((i) => i.group === g)).toBe(true);
    expect(clientNav.filter((i) => !i.group).every((i) => i.bottom)).toBe(true);
    expect(clientNav.at(-1)!.group).toBe("footer");
    expect(bySection(clientNav, clientNavGroups).map((i) => i.href)).toEqual(clientNav.map((i) => i.href));
  });
  it("jeder Menüpunkt hat eine Kurzerklärung und jede Gruppe einen Namen in de/en/tr", () => {
    for (const dict of [de, en, tr]) {
      for (const item of clientNav) {
        const text = lookup(dict, navHelpKey(item.label, item.href));
        expect(typeof text, `${item.label}`).toBe("string");
        expect((text as string).length).toBeLessThanOrEqual(160);
      }
      for (const g of clientNavGroups) expect(typeof lookup(dict, `navMenu.groups.${g}`)).toBe("string");
    }
  });
  it("Gruppen-Platzhalter passen zum Pfadformat der Kunden-App und lassen sich zurücklesen", () => {
    for (const g of clientNavGroups) expect(isClientNavPath(groupToken(g, "client"))).toBe(true);
    expect(groupOrderFrom(null, "client")).toEqual([...clientNavGroups]);
    const order = [groupToken("account", "client"), groupToken("myCoaching", "client"), groupToken("sales"), "/kunde/erfolge", "/kunde/challenges"];
    const groups = groupOrderFrom(order, "client");
    expect(groups).toEqual(["account", "myCoaching", "health", "motivation"]);
    const result = bySection(applyNavOrder(clientNav, order), groups);
    expect(groupsIn(result)).toEqual(groups);
    expect(result.at(-1)!.href).toBe("/kunde/einstellungen");
    expect(result.filter((i) => i.group === "motivation")[0].href).toBe("/kunde/erfolge");
  });
});
