import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 6a: Automatisierungen mit Bedingungen, Wartezeiten, bedingten Schritten und Testmodus. */
let owner: TestUser, assist: TestUser, outsider: TestUser, u1: TestUser, u2: TestUser;
let org: string, otherOrg: string, group: string, foreignGroup: string, auto: string;

async function process() {
  return (await admin().rpc("process_automation_runs", { p_limit: 500 })).data as { done: number; failed: number; waiting: number };
}
async function newClient(tags: string[]) {
  const id = randomUUID();
  await admin().from("clients").insert({ id, organization_id: org, first_name: "K", last_name: "Test", status: "active", tags });
  return id;
}

beforeAll(async () => {
  [owner, assist, outsider, u1, u2] = await Promise.all(["p6-owner", "p6-assist", "p6-out", "p6-u1", "p6-u2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P6", p_slug: slug("p6") })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "P6 X", p_slug: slug("p6x") })).data as string;
  await admin().from("automation_settings").update({ quiet_hours_enabled: false }).eq("organization_id", org);
  await admin().from("organization_members").insert({ organization_id: org, user_id: assist.id, role: "assistant_coach" });
  group = randomUUID(); foreignGroup = randomUUID();
  await admin().from("client_groups").insert([{ id: group, organization_id: org, name: "Gruppe A" }, { id: foreignGroup, organization_id: otherOrg, name: "Fremd" }]);
});

describe("Validierung", () => {
  it("prüft Schritte, Wartezeiten und Bedingungen (Gruppe der eigenen Organisation)", async () => {
    const base = { organization_id: org, trigger: "client_joined" as const, name: "Test" };
    const bad = [
      { ...base, actions: [{ type: "wait", hours: 5 }] },
      { ...base, actions: [{ type: "wait", hours: 0 }, { type: "notify_coach" }] },
      { ...base, actions: [{ type: "notify_coach", when: { kind: "client_group", value: foreignGroup } }] },
      { ...base, actions: [{ type: "notify_coach" }], conditions: [{ kind: "client_status", value: "gelöscht" }] },
      { ...base, actions: Array.from({ length: 13 }, () => ({ type: "notify_coach" })) },
    ];
    for (const row of bad) expect((await owner.client.from("automations").insert(row)).error).not.toBeNull();
    auto = randomUUID();
    const ok = await owner.client.from("automations").insert({
      ...base, id: auto, name: "Mehrstufig", enabled: true,
      conditions: [{ kind: "client_tag", value: "vip" }],
      actions: [
        { type: "notify_coach" }, { type: "wait", hours: 2 },
        { type: "notify_client", when: { kind: "client_group", value: group } },
        { type: "create_task", title: "Nachfassen", dueDays: 1, when: { kind: "client_group", value: group, negate: true } },
      ],
    });
    expect(ok.error).toBeNull();
    expect((await assist.client.from("automations").update({ conditions: [] }).eq("id", auto).select("id")).data ?? []).toEqual([]);
  });
});

describe("Ausführung", () => {
  it("Bedingung nicht erfüllt → übersprungen", async () => {
    const c = await newClient(["standard"]);
    await admin().from("clients").update({ user_id: u1.id }).eq("id", c);
    await process();
    const run = (await admin().from("automation_runs").select("status, result").eq("automation_id", auto).eq("client_id", c).single()).data!;
    expect(run.status).toBe("skipped");
    expect(run.result).toMatchObject({ skipped: "conditions" });
  });

  it("Wartezeit pausiert den Ablauf, danach laufen nur zutreffende Schritte", async () => {
    const c = await newClient(["VIP"]);
    await admin().from("client_group_members").insert({ organization_id: org, group_id: group, client_id: c });
    await admin().from("clients").update({ user_id: u2.id }).eq("id", c);
    const r1 = await process();
    expect(r1.waiting).toBeGreaterThanOrEqual(1);
    const waiting = (await admin().from("automation_runs").select("id, status, next_step, scheduled_for, result").eq("automation_id", auto).eq("client_id", c).single()).data!;
    expect(waiting).toMatchObject({ status: "pending", next_step: 2, result: { actions: ["notify_coach", "wait"] } });
    expect(new Date(waiting.scheduled_for).getTime() - Date.now()).toBeGreaterThan(110 * 60_000);
    expect((await owner.client.from("notifications").select("type_key").eq("type_key", "coach.client_joined")).data).toHaveLength(1);
    // Noch nicht fällig → nichts passiert
    await process();
    expect((await u2.client.from("notifications").select("id")).data).toEqual([]);
    await admin().from("automation_runs").update({ scheduled_for: new Date(Date.now() - 1000).toISOString() }).eq("id", waiting.id);
    await process();
    const done = (await admin().from("automation_runs").select("status, result").eq("id", waiting.id).single()).data!;
    expect(done.status).toBe("done");
    expect(done.result).toEqual({ actions: ["notify_coach", "wait", "notify_client", "create_task:condition"] });
    expect((await u2.client.from("notifications").select("type_key")).data).toEqual([{ type_key: "client.client_joined" }]);
    expect((await admin().from("tasks").select("id").eq("source_id", auto)).data).toEqual([]);
  });
});

describe("Testmodus", () => {
  it("zeigt den Probelauf nur berechtigten Nutzern, ohne etwas auszuführen", async () => {
    const c = await newClient(["vip"]);
    const before = (await admin().from("automation_runs").select("id").eq("automation_id", auto)).data!.length;
    const { data, error } = await owner.client.rpc("automation_preview", { p_automation: auto, p_client: c });
    expect(error).toBeNull();
    const p = data as { conditions_ok: boolean; steps: { type: string; runs: boolean; reason: string | null; after_hours: number }[] };
    expect(p.conditions_ok).toBe(true);
    expect(p.steps.map((s) => [s.type, s.runs, s.reason, s.after_hours])).toEqual([
      ["notify_coach", true, null, 0], ["wait", true, null, 0], ["notify_client", false, "condition", 2], ["create_task", true, null, 2],
    ]);
    expect((await admin().from("automation_runs").select("id").eq("automation_id", auto)).data!.length).toBe(before);
    expect((await assist.client.rpc("automation_preview", { p_automation: auto, p_client: c })).error).not.toBeNull();
    expect((await outsider.client.rpc("automation_preview", { p_automation: auto, p_client: c })).error).not.toBeNull();
    expect((await owner.client.rpc("process_automation_runs", { p_limit: 1 })).error).not.toBeNull();
  });
});
