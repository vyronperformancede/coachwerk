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
