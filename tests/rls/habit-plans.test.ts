import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Wenn-Dann-Pläne und Ketten: Kunde pflegt, Coach liest, keine fremden Gewohnheiten, keine Kreise. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;
const h: string[] = [];
let foreignHabit: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["hp-owner", "hp-coach", "hp-client", "hp-client2", "hp-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Plan A", p_slug: slug("hp-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Plan B", p_slug: slug("hp-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  for (let i = 0; i < 3; i++) h.push(randomUUID());
  foreignHabit = randomUUID();
  const base = { organization_id: org, kind: "check", frequency: "daily", start_date: "2026-12-01" };
  expect((await admin().from("habits").insert([
    ...h.map((id, i) => ({ ...base, id, client_id: clientRow, title: `H${i}` })),
    { ...base, id: foreignHabit, client_id: otherRow, title: "fremd" },
  ])).error).toBeNull();
});

describe("Wenn-Dann-Pläne", () => {
  it("Kunde legt Plan und Kette an", async () => {
    expect((await client.client.from("habit_plans").insert({ habit_id: h[0], organization_id: org, client_id: clientRow, cue: "ich aufstehe" })).error).toBeNull();
    expect((await client.client.from("habit_plans").insert({ habit_id: h[1], organization_id: org, client_id: clientRow, after_habit_id: h[0] })).error).toBeNull();
    expect((await client.client.from("habit_plans").insert({ habit_id: h[2], organization_id: org, client_id: clientRow, after_habit_id: h[1] })).error).toBeNull();
  });

  it("Kreise und fremde Gewohnheiten werden abgelehnt", async () => {
    expect((await client.client.from("habit_plans").update({ after_habit_id: h[2] }).eq("habit_id", h[0])).error?.message).toContain("habit_plan_cycle");
    expect((await client.client.from("habit_plans").update({ after_habit_id: foreignHabit }).eq("habit_id", h[0])).error?.message).toContain("habit_plan_owner");
  });

  it("Coach liest, ändert aber nicht", async () => {
    expect((await coach.client.from("habit_plans").select("habit_id").eq("client_id", clientRow)).data).toHaveLength(3);
    expect((await coach.client.from("habit_plans").insert({ habit_id: foreignHabit, organization_id: org, client_id: otherRow, cue: "x" })).error).not.toBeNull();
    await coach.client.from("habit_plans").update({ cue: "geändert" }).eq("habit_id", h[0]);
    expect((await admin().from("habit_plans").select("cue").eq("habit_id", h[0]).single()).data?.cue).toBe("ich aufstehe");
  });

  it("andere Kunden und fremde Organisationen sehen nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      expect((await u.client.from("habit_plans").select("habit_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    }
    expect((await otherClient.client.from("habit_plans").insert({ habit_id: h[0], organization_id: org, client_id: clientRow, cue: "x" })).error).not.toBeNull();
  });
});
