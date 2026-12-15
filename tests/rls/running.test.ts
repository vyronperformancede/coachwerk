import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten fürs Lauftraining: Laufpläne, Laufdetails, GPX-Strecken. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string;

const plan = (clientId: string, by: string, id = randomUUID()) => ({
  id, organization_id: orgA, client_id: clientId, race: "half", level: "beginner", race_date: "2027-04-25", days: [2, 4, 7], long_day: 7, created_by: by,
});
const run = (clientId: string, by: string, extra: Record<string, unknown> = {}) => ({
  id: randomUUID(), organization_id: orgA, client_id: clientId, activity_type: "running", status: "completed", performed_on: "2027-02-02",
  duration_min: 30, duration_s: 1800, distance_km: 5.5, created_by: by, ...extra,
});
const track = (activityId: string, clientId: string) => ({ activity_id: activityId, organization_id: orgA, client_id: clientId, track: [[48.17, 11.55], [48.171, 11.551]], splits: [], profile: [] });

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["r-ownerA", "r-ownerB", "r-clientA", "r-clientA2", "r-coachA", "r-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Run A", p_slug: slug("run-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Run B", p_slug: slug("run-b") });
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

describe("Laufpläne", () => {
  it("Kunde legt eigenen Plan an, Coach ändert ihn, Fremde sehen nichts", async () => {
    const id = randomUUID();
    expect((await clientA.client.from("running_plans").insert(plan(clientRowA, clientA.id, id))).error).toBeNull();
    // nur ein Plan je Kunde
    expect((await clientA.client.from("running_plans").insert(plan(clientRowA, clientA.id))).error).not.toBeNull();
    expect((await coachA.client.from("running_plans").update({ goal_time_s: 6900 }).eq("id", id).select("id")).data).toHaveLength(1);
    for (const u of [clientA2, ownerB, staffA]) {
      expect((await u.client.from("running_plans").select("id").eq("client_id", clientRowA)).data).toEqual([]);
      expect((await u.client.from("running_plans").update({ goal_time_s: 100 }).eq("id", id).select("id")).data ?? []).toEqual([]);
    }
    // Fremder Kunde / nicht zugeordneter Coach können keinen Plan für Kunde A anlegen
    expect((await clientA2.client.from("running_plans").insert(plan(clientRowA2, clientA2.id))).error).toBeNull();
    expect((await coachA.client.from("running_plans").update({ level: "advanced" }).eq("client_id", clientRowA2).select("id")).data ?? []).toEqual([]);
    // Prüfregeln: langer Lauf muss Trainingstag sein, 3–5 Tage
    expect((await clientA2.client.from("running_plans").update({ long_day: 1 }).eq("client_id", clientRowA2)).error).not.toBeNull();
    expect((await clientA2.client.from("running_plans").update({ days: [1, 7] }).eq("client_id", clientRowA2)).error).not.toBeNull();
  });
});

describe("Läufe und Strecken", () => {
  it("nur der Kunde erfasst Laufdetails; Plan muss zum Kunden gehören", async () => {
    const own = (await clientA.client.from("running_plans").select("id").eq("client_id", clientRowA).single()).data!.id;
    const foreign = (await clientA2.client.from("running_plans").select("id").eq("client_id", clientRowA2).single()).data!.id;
    const r = run(clientRowA, clientA.id, { run_kind: "tempo", running_plan_id: own, plan_session: "1-0", best_efforts: { "5k": 1500 } });
    expect((await clientA.client.from("activities").insert(r)).error).toBeNull();
    expect((await clientA.client.from("activities").insert(run(clientRowA, clientA.id, { running_plan_id: foreign }))).error?.message).toContain("plan_client_mismatch");
    // Coach darf Laufdetails nicht ändern
    expect((await coachA.client.from("activities").update({ duration_s: 1000 }).eq("id", r.id)).error?.message).toContain("logging_client_only");
    expect((await coachA.client.from("activities").update({ run_kind: "race" }).eq("id", r.id)).error?.message).toContain("logging_client_only");
    // Strecke: nur eigener Kunde, Coach liest
    expect((await clientA.client.from("activity_tracks").insert(track(r.id, clientRowA))).error).toBeNull();
    expect((await clientA2.client.from("activity_tracks").insert(track(r.id, clientRowA2))).error).not.toBeNull();
    expect((await coachA.client.from("activity_tracks").select("activity_id").eq("activity_id", r.id)).data).toHaveLength(1);
    for (const u of [clientA2, ownerB, staffA]) expect((await u.client.from("activity_tracks").select("activity_id").eq("activity_id", r.id)).data).toEqual([]);
    expect((await coachA.client.from("activity_tracks").delete().eq("activity_id", r.id).select("activity_id")).data ?? []).toEqual([]);
  });
  it("Plan löschen löst die Verknüpfung, Läufe bleiben (auch wenn der Coach löscht)", async () => {
    expect((await coachA.client.from("running_plans").delete().eq("client_id", clientRowA)).error).toBeNull();
    const rows = (await clientA.client.from("activities").select("id, running_plan_id").eq("client_id", clientRowA)).data!;
    expect(rows).toHaveLength(1);
    expect(rows[0].running_plan_id).toBeNull();
    // Löschen des Laufs entfernt die Strecke
    await clientA.client.from("activities").delete().eq("id", rows[0].id);
    expect((await admin().from("activity_tracks").select("activity_id").eq("activity_id", rows[0].id)).data).toEqual([]);
  });
});
