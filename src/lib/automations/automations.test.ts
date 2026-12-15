import { describe, expect, it } from "vitest";
import { parseActions } from "./index";

const getter = (o: Record<string, string>) => (k: string) => o[k] ?? null;

describe("parseActions", () => {
  it("liest gewählte Aktionen mit Pflichtfeldern", () => {
    expect(parseActions(getter({ act_notify_coach: "on", act_message_client: "on", template_message_client: " Hallo {vorname} " })))
      .toEqual([{ type: "notify_coach" }, { type: "message_client", template: "Hallo {vorname}" }]);
    expect(parseActions(getter({ act_create_task: "on", task_title: "Anrufen", task_due: "2" }))).toEqual([{ type: "create_task", title: "Anrufen", dueDays: 2 }]);
  });
  it("lehnt leere oder ungültige Eingaben ab", () => {
    expect(parseActions(getter({}))).toBeNull();
    expect(parseActions(getter({ act_email_client: "on", template_email_client: "" }))).toBeNull();
    expect(parseActions(getter({ act_create_task: "on", task_title: "x", task_due: "99" }))).toBeNull();
    expect(parseActions(getter({ act_unknown: "on" }))).toBeNull();
  });
});

import { parseFlow, splitWait, validCondition } from "./index";

describe("parseFlow", () => {
  const g = "3f1d2c4b-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
  it("liest mehrstufige Abläufe mit Wartezeit und bedingten Schritten", () => {
    const r = parseFlow(JSON.stringify([
      { type: "notify_client" }, { type: "wait", hours: 48 },
      { type: "message_client", template: " Hallo ", when: { kind: "has_account", value: "true" } },
      { type: "create_task", title: "Anrufen", dueDays: 1, when: { kind: "client_tag", value: " VIP ", negate: true } },
    ]), JSON.stringify([{ kind: "client_group", value: g }]));
    expect(r).toEqual({
      steps: [
        { type: "notify_client" }, { type: "wait", hours: 48 },
        { type: "message_client", template: "Hallo", when: { kind: "has_account", value: "true" } },
        { type: "create_task", title: "Anrufen", dueDays: 1, when: { kind: "client_tag", value: "VIP", negate: true } },
      ],
      conditions: [{ kind: "client_group", value: g }],
    });
  });
  it("lehnt ungültige Abläufe ab", () => {
    expect(parseFlow("kein json", "[]")).toBeNull();
    expect(parseFlow(JSON.stringify([{ type: "wait", hours: 2 }]), "[]")).toBeNull();
    expect(parseFlow(JSON.stringify([{ type: "wait", hours: 0 }, { type: "notify_coach" }]), "[]")).toBeNull();
    expect(parseFlow(JSON.stringify([{ type: "notify_coach", when: { kind: "x", value: "1" } }]), "[]")).toBeNull();
    expect(parseFlow(JSON.stringify([{ type: "wait", hours: 2, when: { kind: "has_account", value: "true" } }, { type: "notify_coach" }]), "[]")).toBeNull();
    expect(parseFlow(JSON.stringify(Array.from({ length: 13 }, () => ({ type: "notify_coach" }))), "[]")).toBeNull();
    expect(parseFlow(JSON.stringify([{ type: "notify_coach" }]), JSON.stringify([{ kind: "client_group", value: "abc" }]))).toBeNull();
  });
  it("prüft Bedingungen und teilt Wartezeiten", () => {
    expect(validCondition({ kind: "client_status", value: "paused" })).toBe(true);
    expect(validCondition({ kind: "client_status", value: "deleted" })).toBe(false);
    expect(splitWait(72)).toEqual({ amount: 3, unit: "days" });
    expect(splitWait(5)).toEqual({ amount: 5, unit: "hours" });
  });
});

describe("Anzeigenamen der System-Automatisierungen", () => {
  const t = ((k: string) => `T:${k}`) as never;
  it("übersetzt unveränderte Standardnamen, eigene Namen bleiben", async () => {
    const { automationDisplayName } = await import("./system-names");
    expect(automationDisplayName({ name: "Geburtstagsgruß", trigger: "client_birthday", is_system: true }, t)).toBe("T:automations.systemNames.client_birthday");
    expect(automationDisplayName({ name: "Mein Gruß", trigger: "client_birthday", is_system: true }, t)).toBe("Mein Gruß");
    expect(automationDisplayName({ name: "Geburtstagsgruß", trigger: "client_birthday", is_system: false }, t)).toBe("Geburtstagsgruß");
  });
});

describe("Standardnamen passen zur Datenbank-Vorlage", () => {
  it("jeder Name steht so in der Seed-Funktion", async () => {
    const { readFileSync } = await import("node:fs");
    const { SYSTEM_AUTOMATION_NAMES } = await import("./system-names");
    const sql = readFileSync("supabase/migrations/20261213004500_birthday_anniversary.sql", "utf8");
    for (const [trigger, name] of Object.entries(SYSTEM_AUTOMATION_NAMES)) expect(sql).toContain(`'${trigger}', '${name}'`);
  });
});
