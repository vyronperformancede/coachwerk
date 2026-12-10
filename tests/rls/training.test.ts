import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser;
let orgA: string, orgB: string, clientRowA: string, clientRowA2: string, programA: string, versionA: string, benchId: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA] = await Promise.all(["t-ownerA", "t-ownerB", "t-clientA", "t-clientA2", "t-coachA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Training A", p_slug: slug("tr-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Training B", p_slug: slug("tr-b") })).data as string;
  for (const [u, id] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" });
  benchId = (await admin().from("exercises").select("id").eq("slug", "bench-press").single()).data!.id;

  const p = await ownerA.client.rpc("create_workout_program", { p_org: orgA, p_name: "Push Pull Legs" });
  expect(p.error).toBeNull();
  programA = p.data as string;
  versionA = (await ownerA.client.from("workout_program_versions").select("id").eq("program_id", programA).single()).data!.id;
});

describe("Übungsbibliothek", () => {
  it("globale Bibliothek ist für alle lesbar und enthält mindestens 250 Übungen", async () => {
    const { count } = await clientA.client.from("exercises").select("id", { count: "exact", head: true }).is("organization_id", null);
    expect(count).toBeGreaterThanOrEqual(250);
  });
  it("Coach kann eigene Übung anlegen, fremde Org sieht sie nicht", async () => {
    const id = randomUUID();
    const ins = await coachA.client.from("exercises").insert({ id, organization_id: orgA, name_de: "Eigene Übung", primary_muscle: "chest", equipment: "other", source: "custom" });
    expect(ins.error).toBeNull();
    expect((await ownerB.client.from("exercises").select("id").eq("id", id)).data).toEqual([]);
    expect((await clientA.client.from("exercises").select("id").eq("id", id)).data).toHaveLength(1);
  });
  it("Bibliotheksübungen sind nicht änderbar und Kunden können keine Übungen anlegen", async () => {
    const upd = await ownerA.client.from("exercises").update({ name_de: "X" }).eq("id", benchId).select();
    expect(upd.data ?? []).toEqual([]);
    const ins = await clientA.client.from("exercises").insert({ organization_id: orgA, name_de: "Hack", primary_muscle: "chest", equipment: "other", source: "custom" });
    expect(ins.error).not.toBeNull();
  });
});

describe("Trainingspläne und Versionierung", () => {
  it("Struktur speichern, veröffentlichen, neuer Entwurf kopiert die Struktur", async () => {
    const save = await ownerA.client.rpc("save_program_structure", {
      p_version: versionA,
      p_structure: [{ label: "Woche 1", days: [{ day_index: 0, name: "Push", exercises: [{ exercise_id: benchId, sets: 3, reps_min: 8, reps_max: 10, rest_seconds: 120 }] }] }],
    });
    expect(save.error).toBeNull();
    expect((await ownerA.client.rpc("publish_program_version", { p_version: versionA })).error).toBeNull();
    // veröffentlichte Version ist nicht mehr änderbar
    const again = await ownerA.client.rpc("save_program_structure", { p_version: versionA, p_structure: [] });
    expect(again.error?.message).toContain("version_not_draft");
    const draft = await ownerA.client.rpc("create_program_draft", { p_program: programA });
    expect(draft.error).toBeNull();
    const { data: ex } = await ownerA.client.from("workout_weeks").select("workout_days(workout_exercises(sets))").eq("version_id", draft.data as string);
    expect(ex![0].workout_days[0].workout_exercises[0].sets).toBe(3);
  });
  it("Fremde Organisation kann Programm weder lesen noch bearbeiten", async () => {
    expect((await ownerB.client.from("workout_programs").select("id").eq("id", programA)).data).toEqual([]);
    const r = await ownerB.client.rpc("save_program_structure", { p_version: versionA, p_structure: [] });
    expect(r.error).not.toBeNull();
    const c = await ownerB.client.rpc("create_workout_program", { p_org: orgA, p_name: "fremd" });
    expect(c.error).not.toBeNull();
  });
  it("Übungen fremder Organisationen können nicht in Pläne eingefügt werden", async () => {
    const foreign = randomUUID();
    await admin().from("exercises").insert({ id: foreign, organization_id: orgB, name_de: "Fremd", primary_muscle: "chest", equipment: "other", source: "custom" });
    const draft = (await ownerA.client.rpc("create_program_draft", { p_program: programA })).data as string;
    const r = await ownerA.client.rpc("save_program_structure", { p_version: draft, p_structure: [{ days: [{ day_index: 1, exercises: [{ exercise_id: foreign }] }] }] });
    expect(r.error?.message).toContain("exercise_not_allowed");
  });
  it("Kunde sieht zugewiesenes Programm nur in veröffentlichter Version", async () => {
    expect((await clientA.client.from("workout_programs").select("id")).data).toEqual([]);
    const asg = await ownerA.client.from("program_assignments").insert({ organization_id: orgA, program_id: programA, client_id: clientRowA, start_date: "2026-01-05" });
    expect(asg.error).toBeNull();
    expect((await clientA.client.from("workout_programs").select("id")).data).toHaveLength(1);
    const { data: versions } = await clientA.client.from("workout_program_versions").select("status").eq("program_id", programA);
    expect(versions!.map((v) => v.status)).toEqual(["published"]);
    expect((await clientA2.client.from("workout_programs").select("id")).data).toEqual([]);
  });
  it("Kunde kann sich nicht selbst Programme zuweisen", async () => {
    const r = await clientA2.client.from("program_assignments").insert({ organization_id: orgA, program_id: programA, client_id: clientRowA2, start_date: "2026-01-05" });
    expect(r.error).not.toBeNull();
  });
});

describe("Workout-Sessions", () => {
  const sessionId = randomUUID();
  it("Kunde erfasst Session und Sätze; Rekorde werden berechnet", async () => {
    const s = await clientA.client.from("workout_sessions").insert({ id: sessionId, organization_id: orgA, client_id: clientRowA, title: "Push" });
    expect(s.error).toBeNull();
    const sets = await clientA.client.from("workout_sets").insert([
      { id: randomUUID(), session_id: sessionId, organization_id: orgA, client_id: clientRowA, exercise_id: benchId, exercise_name: "Bankdrücken", set_index: 0, weight_kg: 80, reps: 8, completed: true },
      { id: randomUUID(), session_id: sessionId, organization_id: orgA, client_id: clientRowA, exercise_id: benchId, exercise_name: "Bankdrücken", set_index: 1, weight_kg: 90, reps: 3, completed: true },
    ]);
    expect(sets.error).toBeNull();
    const { data: prs } = await clientA.client.from("personal_records").select("kind, value").eq("exercise_id", benchId).order("kind");
    const map = Object.fromEntries(prs!.map((p) => [p.kind, Number(p.value)]));
    expect(map.max_weight).toBe(90);
    expect(map.e1rm).toBe(101.3); // 80 × (1 + 8/30) = 101.33 > 90 × 1.1 = 99
    expect(map.max_reps).toBe(8);
  });
  it("Doppelter Sync derselben Session-ID ist idempotent abweisbar", async () => {
    const dup = await clientA.client.from("workout_sessions").insert({ id: sessionId, organization_id: orgA, client_id: clientRowA, title: "Push" });
    expect(dup.error?.code).toBe("23505");
  });
  it("Anderer Kunde und fremde Org sehen die Session nicht; Coach mit Zuweisung schon", async () => {
    expect((await clientA2.client.from("workout_sessions").select("id").eq("id", sessionId)).data).toEqual([]);
    expect((await ownerB.client.from("workout_sets").select("id").eq("session_id", sessionId)).data).toEqual([]);
    expect((await ownerA.client.from("workout_sessions").select("id").eq("id", sessionId)).data).toHaveLength(1);
    expect((await coachA.client.from("workout_sessions").select("id").eq("id", sessionId)).data).toEqual([]); // nicht zugewiesen
  });
  it("Kunde kann keine Session für andere Kunden anlegen", async () => {
    const r = await clientA.client.from("workout_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, title: "x" });
    expect(r.error).not.toBeNull();
    const r2 = await clientA.client.from("workout_sets").insert({ id: randomUUID(), session_id: sessionId, organization_id: orgA, client_id: clientRowA2, exercise_name: "x", set_index: 0 });
    expect(r2.error).not.toBeNull();
  });
});
