import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Widget-Knöpfe (iPhone): eigener Schlüssel nur für eigene Kundenzeile, Aktion nur über Server (service_role) mit Hash. */
let owner: TestUser, c1: TestUser, c2: TestUser;
let org: string, cl1: string, cl2: string, habit1: string, habit2: string;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  [owner, c1, c2] = await Promise.all(["wa-owner", "wa-c1", "wa-c2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "WA", p_slug: slug("wa") })).data as string;
  [cl1, cl2, habit1, habit2] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([c1, c2].map((c) => ({ organization_id: org, user_id: c.id, role: "client" })));
  await admin().from("habits").insert([
    { id: habit1, organization_id: org, client_id: cl1, title: "Dehnen", start_date: today() },
    { id: habit2, organization_id: org, client_id: cl2, title: "Lesen", start_date: today() },
  ]);
});

describe("Widget-Aktionen", () => {
  it("Schlüssel nur für die eigene Kundenzeile; Tabelle für Nutzer unsichtbar", async () => {
    expect((await c2.client.rpc("set_widget_token", { p_client: cl1, p_hash: hash("x") })).data).toBe(false);
    expect((await c1.client.rpc("set_widget_token", { p_client: cl1, p_hash: "kein-hash" })).data).toBe(false);
    expect((await c1.client.rpc("set_widget_token", { p_client: cl1, p_hash: hash("wgt_eins") })).data).toBe(true);
    expect((await c1.client.from("widget_tokens").select("client_id")).data ?? []).toEqual([]);
    expect((await admin().from("widget_tokens").select("client_id").eq("token_hash", hash("wgt_eins"))).data).toEqual([{ client_id: cl1 }]);
  });

  it("Aktion nur für service_role; Wasser addiert, Gewohnheit nur eigene", async () => {
    const args = { p_hash: hash("wgt_eins"), p_kind: "water", p_date: today(), p_ml: 250, p_habit: null as unknown as string, p_done: false };
    expect((await c1.client.rpc("widget_action", args)).error).not.toBeNull();
    expect((await admin().rpc("widget_action", args)).data).toBe("ok");
    expect((await admin().rpc("widget_action", args)).data).toBe("ok");
    expect((await admin().from("water_logs").select("ml").eq("client_id", cl1).single()).data!.ml).toBe(500);
    expect((await admin().rpc("widget_action", { ...args, p_ml: 5000 })).data).toBe("invalid");
    expect((await admin().rpc("widget_action", { ...args, p_date: "2020-01-01" })).data).toBe("invalid");
    expect((await admin().rpc("widget_action", { ...args, p_hash: hash("falsch") })).data).toBe("invalid");
    // Fremde Gewohnheit lässt sich nicht abhaken
    expect((await admin().rpc("widget_action", { ...args, p_kind: "habit", p_habit: habit2, p_done: true })).data).toBe("invalid");
    expect((await admin().rpc("widget_action", { ...args, p_kind: "habit", p_habit: habit1, p_done: true })).data).toBe("ok");
    expect((await admin().from("habit_logs").select("value").eq("habit_id", habit1)).data).toHaveLength(1);
    expect((await admin().rpc("widget_action", { ...args, p_kind: "habit", p_habit: habit1, p_done: false })).data).toBe("ok");
    expect((await admin().from("habit_logs").select("value").eq("habit_id", habit1)).data).toHaveLength(0);
  });

  it("Widerruf löscht den Schlüssel", async () => {
    await c1.client.rpc("revoke_widget_tokens");
    expect((await admin().from("widget_tokens").select("client_id").eq("client_id", cl1)).data).toEqual([]);
    expect((await admin().rpc("widget_action", { p_hash: hash("wgt_eins"), p_kind: "water", p_date: today(), p_ml: 250, p_habit: null as unknown as string, p_done: false })).data).toBe("invalid");
  });
});
