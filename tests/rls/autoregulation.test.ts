import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Autoregulation: Regeln und Freigaben nur durch berechtigtes Team, Änderung nur im Entwurf eines Kundenplans. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, orgB: string, clientRowA: string, programInd: string, programShared: string, weInd: string, weShared: string;

async function program(org: string, client: string | null, exerciseId: string) {
  const id = randomUUID(), ver = randomUUID(), week = randomUUID(), day = randomUUID(), we = randomUUID();
  await admin().from("workout_programs").insert({ id, organization_id: org, name: "P", client_id: client });
  await admin().from("workout_program_versions").insert({ id: ver, program_id: id, organization_id: org, version: 1, status: "published", effective_from: "2026-01-01", published_at: new Date().toISOString() });
  await admin().from("workout_weeks").insert({ id: week, version_id: ver, organization_id: org, week_index: 0 });
  await admin().from("workout_days").insert({ id: day, week_id: week, organization_id: org, day_index: 0 });
  await admin().from("workout_exercises").insert({ id: we, day_id: day, organization_id: org, exercise_id: exerciseId, sort_order: 0, sets: 3, reps_min: 8, reps_max: 12, weight_kg: 60 });
  return { id, we };
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, coachA, staffA] = await Promise.all(["ar-ownerA", "ar-ownerB", "ar-clientA", "ar-coachA", "ar-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Autoreg A", p_slug: slug("ar-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Autoreg B", p_slug: slug("ar-b") })).data as string;
  clientRowA = randomUUID();
  await admin().from("clients").insert({ id: clientRowA, organization_id: orgA, first_name: "K", user_id: clientA.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: clientA.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
  const { data: ex } = await admin().from("exercises").select("id").is("organization_id", null).limit(1).single();
  ({ id: programInd, we: weInd } = await program(orgA, clientRowA, ex!.id));
  ({ id: programShared, we: weShared } = await program(orgA, null, ex!.id));
});

const decide = (u: TestUser, we: string, weight: number | null, decision = "applied") =>
  u.client.rpc("decide_training_adjustment", { p_workout_exercise: we, p_decision: decision, p_kind: "increase_weight", p_method: "double", p_reason: "doubleTop", p_weight: weight ?? undefined });

describe("Progressionsregeln", () => {
  it("Coach speichert Regeln; Kunde, Mitarbeiter ohne Recht und fremde Org nicht", async () => {
    expect((await coachA.client.from("progression_rules").insert({ organization_id: orgA, client_id: clientRowA, method: "rir" })).error).toBeNull();
    for (const u of [clientA, staffA, ownerB]) {
      expect((await u.client.from("progression_rules").insert({ organization_id: orgA, client_id: null, method: "rpe" })).error).not.toBeNull();
    }
    expect((await ownerB.client.from("progression_rules").insert({ organization_id: orgB, client_id: clientRowA, method: "rpe" })).error).not.toBeNull();
    expect((await clientA.client.from("progression_rules").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("progression_rules").select("id")).data).toEqual([]);
  });
});

describe("Freigabe von Vorschlägen", () => {
  it("schreibt nur in den Entwurf des individuellen Plans und protokolliert", async () => {
    const r = await decide(coachA, weInd, 62.5);
    expect(r.error).toBeNull();
    const { data: published } = await admin().from("workout_exercises").select("weight_kg").eq("id", weInd).single();
    expect(Number(published!.weight_kg)).toBe(60);
    const { data: draft } = await admin().from("workout_program_versions").select("id").eq("program_id", programInd).eq("status", "draft").single();
    const { data: drafted } = await admin().from("workout_exercises").select("weight_kg, workout_days!inner(workout_weeks!inner(version_id))").eq("workout_days.workout_weeks.version_id", draft!.id);
    expect(drafted?.map((d) => Number(d.weight_kg))).toEqual([62.5]);
    expect((await coachA.client.from("training_adjustments").select("decision").eq("client_id", clientRowA)).data).toEqual([{ decision: "applied" }]);
  });
  it("lehnt zu große Erhöhungen und geteilte Pläne ab", async () => {
    expect((await decide(coachA, weInd, 80)).error?.message).toContain("increase_too_large");
    expect((await decide(coachA, weShared, 62.5)).error?.message).toContain("program_not_individual");
    void programShared;
  });
  it("Kunde, Mitarbeiter und fremde Org dürfen nicht freigeben oder lesen", async () => {
    for (const u of [clientA, staffA, ownerB]) expect((await decide(u, weInd, 61)).error).not.toBeNull();
    for (const u of [clientA, staffA, ownerB]) expect((await u.client.from("training_adjustments").select("id")).data).toEqual([]);
    expect((await coachA.client.from("training_adjustments").insert({ organization_id: orgA, client_id: clientRowA, exercise_name: "x", kind: "manual", decision: "applied" })).error).not.toBeNull();
  });
  it("Ablehnung wird protokolliert ohne Planänderung", async () => {
    expect((await decide(coachA, weInd, null, "rejected")).error).toBeNull();
    expect((await coachA.client.from("training_adjustments").select("decision").eq("client_id", clientRowA)).data).toHaveLength(2);
  });
});
