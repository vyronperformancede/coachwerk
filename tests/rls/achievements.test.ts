import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Erfolge und Abzeichen: Freischalten nur aus eigenen Daten, Sichtbarkeit nur für Kunde und zuständiges Team. */
let owner: TestUser, coach: TestUser, staff: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

beforeAll(async () => {
  [owner, coach, staff, client, otherClient, foreignOwner] = await Promise.all(["ac-owner", "ac-coach", "ac-staff", "ac-client", "ac-client2", "ac-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Achievements A", p_slug: slug("ac-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Achievements B", p_slug: slug("ac-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: org, user_id: staff.id, role: "staff" });
  // 12 Trainings in 12 aufeinanderfolgenden Wochen
  const sessions = Array.from({ length: 12 }, (_, i) => ({
    id: randomUUID(), organization_id: org, client_id: clientRow, title: "Ganzkörper", status: "completed",
    started_at: new Date(Date.UTC(2026, 8, 7 + i * 7, 9)).toISOString(), finished_at: new Date(Date.UTC(2026, 8, 7 + i * 7, 10)).toISOString(),
  }));
  expect((await admin().from("workout_sessions").insert(sessions)).error).toBeNull();
});

describe("Erfolge", () => {
  it("Katalog ist für angemeldete Nutzer lesbar", async () => {
    const { data } = await client.client.from("achievement_definitions").select("key");
    expect(data!.length).toBeGreaterThan(40);
  });

  it("Kunde schaltet aus eigenen Daten frei und erhält eine Benachrichtigung", async () => {
    const { data: n, error } = await client.client.rpc("sync_achievements", { p_client: clientRow });
    expect(error).toBeNull();
    expect(n).toBeGreaterThanOrEqual(6); // workouts:1, :10, Wochen 2/4/8/12
    const { data: rows } = await client.client.from("client_achievements").select("achievement_key, seen_at").eq("client_id", clientRow);
    const keys = rows!.map((r) => r.achievement_key);
    expect(keys).toEqual(expect.arrayContaining(["workouts:1", "workouts:10", "workout_week_streak:12"]));
    expect(keys).not.toContain("workouts:25");
    expect((await client.client.rpc("sync_achievements", { p_client: clientRow })).data).toBe(0);
    const { data: notes } = await client.client.from("notifications").select("type_key, link").eq("type_key", "achievements.unlocked");
    expect(notes).toEqual([{ type_key: "achievements.unlocked", link: "/kunde/erfolge" }]);
    const { data: progress } = await client.client.rpc("achievement_progress", { p_client: clientRow });
    expect((progress as { metric: string; value: number }[]).find((p) => p.metric === "workouts")?.value).toBe(12);
  });

  it("Abzeichen können nicht direkt eingetragen oder geändert werden", async () => {
    expect((await client.client.from("client_achievements").insert({ client_id: clientRow, organization_id: org, achievement_key: "workouts:500" })).error).not.toBeNull();
    const upd = await client.client.from("client_achievements").update({ unlocked_at: "2020-01-01T00:00:00Z" }).eq("client_id", clientRow).select("achievement_key");
    expect(upd.data ?? []).toEqual([]);
    expect((await client.client.from("achievement_definitions").update({ threshold: 1 }).eq("key", "workouts:500").select("key")).data ?? []).toEqual([]);
  });

  it("zuständiger Coach sieht die Abzeichen; andere Kunden, Mitarbeitende ohne Zugriff und fremde Organisationen nicht", async () => {
    expect((await coach.client.from("client_achievements").select("achievement_key").eq("client_id", clientRow)).data!.length).toBeGreaterThan(0);
    expect((await coach.client.rpc("achievement_progress", { p_client: clientRow })).error).toBeNull();
    for (const u of [otherClient, foreignOwner, staff]) {
      expect((await u.client.from("client_achievements").select("achievement_key").eq("client_id", clientRow)).data ?? []).toEqual([]);
      expect((await u.client.rpc("sync_achievements", { p_client: clientRow })).error?.message).toContain("forbidden");
      expect((await u.client.rpc("achievement_progress", { p_client: clientRow })).error?.message).toContain("forbidden");
    }
    expect((await client.client.rpc("sync_achievements", { p_client: otherRow })).error?.message).toContain("forbidden");
  });

  it("nur der Kunde selbst markiert als gesehen", async () => {
    expect((await coach.client.rpc("mark_achievements_seen", { p_client: clientRow })).error?.message).toContain("forbidden");
    expect((await client.client.rpc("mark_achievements_seen", { p_client: clientRow })).error).toBeNull();
    const { data } = await client.client.from("client_achievements").select("seen_at").eq("client_id", clientRow).is("seen_at", null);
    expect(data).toEqual([]);
  });
});
