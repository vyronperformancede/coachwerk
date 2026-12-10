import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 7a: Personal-Training-Live-Modus (Trainer erfasst Einheiten mehrerer Athleten). */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser, outsider: TestUser;
let org: string, cl1: string, cl2: string, live: string, ws1: string;

beforeAll(async () => {
  [owner, coach, other, c1, outsider] = await Promise.all(["p7-owner", "p7-coach", "p7-other", "p7-c1", "p7-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P7", p_slug: slug("p7") })).data as string;
  await outsider.client.rpc("create_organization", { p_name: "P7 X", p_slug: slug("p7x") });
  cl1 = randomUUID(); cl2 = randomUUID();
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", status: "active" },
  ]);
  await admin().from("organization_members").insert({ organization_id: org, user_id: c1.id, role: "client" });
  const cm = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  await admin().from("coach_client_assignments").insert([
    { organization_id: org, client_id: cl1, member_id: cm.id, is_primary: true },
    { organization_id: org, client_id: cl2, member_id: cm.id, is_primary: true },
  ]);
});

describe("Live-Einheiten", () => {
  it("Trainer legt Einheit und Teilnahmen für zugewiesene Athleten an", async () => {
    live = randomUUID();
    expect((await c1.client.from("live_sessions").insert({ id: randomUUID(), organization_id: org, coach_user_id: c1.id, title: "x" })).error).not.toBeNull();
    expect((await coach.client.from("live_sessions").insert({ id: live, organization_id: org, coach_user_id: owner.id, title: "PT" })).error).toBeNull();
    expect((await admin().from("live_sessions").select("coach_user_id").eq("id", live).single()).data!.coach_user_id).toBe(coach.id);
    ws1 = randomUUID();
    const r = await coach.client.from("workout_sessions").insert([
      { id: ws1, organization_id: org, client_id: cl1, live_session_id: live, title: "PT", status: "in_progress" },
      { id: randomUUID(), organization_id: org, client_id: cl2, live_session_id: live, title: "PT", status: "in_progress" },
    ]);
    expect(r.error).toBeNull();
    expect((await admin().from("workout_sessions").select("logged_by").eq("id", ws1).single()).data!.logged_by).toBe(coach.id);
    // Ohne live_session_id darf der Trainer keine Kunden-Session anlegen; fremder Coach ohne Zuweisung gar nicht
    expect((await coach.client.from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: cl1, title: "x", status: "in_progress" })).error).not.toBeNull();
    expect((await other.client.from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: cl1, live_session_id: live, title: "x", status: "in_progress" })).error).not.toBeNull();
    expect((await outsider.client.from("live_sessions").select("id")).data).toEqual([]);
  });

  it("Sätze: Trainer schreibt, Kunde liest nur und kann Live-Sätze nicht ändern", async () => {
    const set = randomUUID();
    expect((await coach.client.from("workout_sets").insert({ id: set, session_id: ws1, organization_id: org, client_id: cl1, exercise_name: "Kniebeuge", exercise_order: 0, set_index: 0, weight_kg: 80, reps: 5, completed: true, completed_at: new Date().toISOString() })).error).toBeNull();
    expect((await c1.client.from("workout_sets").select("weight_kg").eq("id", set).single()).data!.weight_kg).toBe(80);
    await c1.client.from("workout_sets").update({ weight_kg: 200 }).eq("id", set);
    await c1.client.from("workout_sets").delete().eq("id", set);
    expect((await admin().from("workout_sets").select("weight_kg").eq("id", set).single()).data!.weight_kg).toBe(80);
    expect((await c1.client.from("workout_sets").insert({ id: randomUUID(), session_id: ws1, organization_id: org, client_id: cl1, exercise_name: "x", exercise_order: 1, set_index: 0 })).error).not.toBeNull();
    await c1.client.from("workout_sessions").update({ notes: "manipuliert" }).eq("id", ws1);
    expect((await admin().from("workout_sessions").select("notes").eq("id", ws1).single()).data!.notes).toBeNull();
    expect((await coach.client.from("workout_sessions").update({ live_session_id: null }).eq("id", ws1)).error).not.toBeNull();
  });

  it("eigene Trainings des Kunden bleiben unverändert möglich", async () => {
    const own = randomUUID();
    expect((await c1.client.from("workout_sessions").insert({ id: own, organization_id: org, client_id: cl1, title: "Selbst", status: "in_progress" })).error).toBeNull();
    expect((await c1.client.from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: cl1, title: "x", status: "in_progress", live_session_id: live })).error).not.toBeNull();
    expect((await c1.client.from("workout_sets").insert({ id: randomUUID(), session_id: own, organization_id: org, client_id: cl1, exercise_name: "Liegestütz", exercise_order: 0, set_index: 0, reps: 10 })).error).toBeNull();
  });
});
