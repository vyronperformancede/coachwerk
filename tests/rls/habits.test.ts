import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Gewohnheiten und Aktivitäten. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string, habitA: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["h-ownerA", "h-ownerB", "h-clientA", "h-clientA2", "h-coachA", "h-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Habits A", p_slug: slug("hb-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Habits B", p_slug: slug("hb-b") });
  for (const [u, id] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
});

describe("Gewohnheiten", () => {
  it("nur zugeordneter Coach legt Gewohnheiten an", async () => {
    habitA = randomUUID();
    const ok = await coachA.client.from("habits").insert({ id: habitA, organization_id: orgA, client_id: clientRowA, title: "Spaziergang", start_date: "2026-01-01", created_by: coachA.id });
    expect(ok.error).toBeNull();
    for (const u of [clientA, staffA, ownerB]) {
      expect((await u.client.from("habits").insert({ organization_id: orgA, client_id: clientRowA, title: "x", start_date: "2026-01-01" })).error).not.toBeNull();
    }
    expect((await coachA.client.from("habits").insert({ organization_id: orgA, client_id: clientRowA2, title: "x", start_date: "2026-01-01" })).error).not.toBeNull();
  });
  it("Kunde protokolliert eigene Gewohnheit; andere sehen/ändern nichts", async () => {
    expect((await clientA.client.from("habit_logs").upsert({ habit_id: habitA, log_date: "2026-01-05", organization_id: orgA, client_id: clientRowA, value: 1 })).error).toBeNull();
    expect((await clientA2.client.from("habit_logs").insert({ habit_id: habitA, log_date: "2026-01-06", organization_id: orgA, client_id: clientRowA2, value: 1 })).error).not.toBeNull();
    expect((await coachA.client.from("habit_logs").insert({ habit_id: habitA, log_date: "2026-01-07", organization_id: orgA, client_id: clientRowA, value: 1 })).error).not.toBeNull();
    expect((await coachA.client.from("habit_logs").select("log_date").eq("habit_id", habitA)).data).toHaveLength(1);
    for (const u of [clientA2, ownerB, staffA]) expect((await u.client.from("habit_logs").select("log_date").eq("habit_id", habitA)).data).toEqual([]);
    // Kunde kann Gewohnheit selbst nicht ändern
    const upd = await clientA.client.from("habits").update({ title: "Hack" }).eq("id", habitA).select("id");
    expect(upd.data ?? []).toEqual([]);
  });
  it("pausierte Gewohnheit nimmt keine Einträge an; Coach kommentiert", async () => {
    await coachA.client.from("habits").update({ paused_at: new Date().toISOString() }).eq("id", habitA);
    expect((await clientA.client.from("habit_logs").insert({ habit_id: habitA, log_date: "2026-01-08", organization_id: orgA, client_id: clientRowA, value: 1 })).error).not.toBeNull();
    expect((await coachA.client.from("habit_comments").insert({ organization_id: orgA, habit_id: habitA, client_id: clientRowA, author_id: coachA.id, body: "Gut dran bleiben" })).error).toBeNull();
    expect((await clientA.client.from("habit_comments").insert({ organization_id: orgA, habit_id: habitA, client_id: clientRowA, author_id: clientA.id, body: "x" })).error).not.toBeNull();
    expect((await clientA.client.from("habit_comments").select("body")).data).toHaveLength(1);
  });
});

describe("Aktivitäten", () => {
  let planned: string;
  it("Coach plant, Kunde erledigt; Rollen dürfen fremde Felder nicht ändern", async () => {
    planned = randomUUID();
    expect((await coachA.client.from("activities").insert({ id: planned, organization_id: orgA, client_id: clientRowA, activity_type: "running", status: "planned", planned_date: "2026-02-01", target_duration_min: 30, planned_by: coachA.id, created_by: coachA.id })).error).toBeNull();
    // Coach kann keine erledigte Aktivität für den Kunden erfassen
    expect((await coachA.client.from("activities").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, activity_type: "running", status: "completed", performed_on: "2026-02-01", duration_min: 30, created_by: coachA.id })).error?.message).toContain("logging_client_only");
    // Kunde kann nicht planen
    expect((await clientA.client.from("activities").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, activity_type: "running", status: "planned", planned_date: "2026-02-01", created_by: clientA.id })).error?.message).toContain("planning_staff_only");
    const done = await clientA.client.from("activities").update({ status: "completed", performed_on: "2026-02-01", duration_min: 32, distance_km: 5.2, rpe: 6 }).eq("id", planned);
    expect(done.error).toBeNull();
    expect((await clientA.client.from("activities").update({ target_duration_min: 10 }).eq("id", planned)).error?.message).toContain("planning_staff_only");
    expect((await coachA.client.from("activities").update({ duration_min: 90 }).eq("id", planned)).error?.message).toContain("logging_client_only");
  });
  it("Kunde erfasst eigene Aktivität; fremde Org sieht nichts", async () => {
    const id = randomUUID();
    expect((await clientA.client.from("activities").insert({ id, organization_id: orgA, client_id: clientRowA, activity_type: "cycling", performed_on: "2026-02-02", duration_min: 45, created_by: clientA.id })).error).toBeNull();
    expect((await clientA2.client.from("activities").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, activity_type: "cycling", performed_on: "2026-02-02", duration_min: 45, created_by: clientA2.id })).error).not.toBeNull();
    for (const u of [clientA2, ownerB, staffA]) expect((await u.client.from("activities").select("id").eq("client_id", clientRowA)).data).toEqual([]);
    expect((await coachA.client.from("activities").select("id").eq("client_id", clientRowA)).data).toHaveLength(2);
  });
});
