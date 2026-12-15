import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

let owner: TestUser, client: TestUser, other: TestUser;
let org: string, clientRow: string, program: string, version: string, squat: string, pushup: string;

const amrap = { key: "A", mode: "amrap", rounds: 1, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: 720, interval_s: null };

beforeAll(async () => {
  [owner, client, other] = await Promise.all(["c-owner", "c-client", "c-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Zirkel", p_slug: slug("zirkel") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Zirkel", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
  squat = (await admin().from("exercises").select("id").eq("slug", "goblet-squat").single()).data!.id;
  pushup = (await admin().from("exercises").select("id").eq("slug", "push-up").single()).data!.id;
  program = (await owner.client.rpc("create_workout_program", { p_org: org, p_name: "Zirkel-Plan" })).data as string;
  version = (await owner.client.from("workout_program_versions").select("id").eq("program_id", program).single()).data!.id;
});

describe("Zirkel im Trainingsplan", () => {
  it("speichert Zirkel-Einstellungen je Tag und kopiert sie in neue Entwürfe", async () => {
    const save = await owner.client.rpc("save_program_structure", {
      p_version: version,
      p_structure: [{ days: [{ day_index: 0, circuits: [amrap], exercises: [
        { exercise_id: squat, group_key: "A", sets: 1, reps_min: 10, reps_max: 10 },
        { exercise_id: pushup, group_key: "A", sets: 1, reps_min: 10, reps_max: 10 },
      ] }] }],
    });
    expect(save.error).toBeNull();
    const { data } = await owner.client.from("workout_weeks").select("workout_days(circuits)").eq("version_id", version);
    expect(data![0].workout_days[0].circuits).toEqual([amrap]);
    expect((await owner.client.rpc("publish_program_version", { p_version: version })).error).toBeNull();
    const draft = (await owner.client.rpc("create_program_draft", { p_program: program })).data as string;
    const copy = await owner.client.from("workout_weeks").select("workout_days(circuits)").eq("version_id", draft);
    expect(copy.data![0].workout_days[0].circuits).toEqual([amrap]);
  });

  it("weist ungültige Zirkel ab (fehlendes Zeitlimit, doppelte Gruppe, zu viele Runden)", async () => {
    const draft = (await owner.client.rpc("create_program_draft", { p_program: program })).data as string;
    for (const circuits of [
      [{ ...amrap, time_cap_s: null }],
      [amrap, amrap],
      [{ ...amrap, mode: "circuit", rounds: 50 }],
      [{ ...amrap, key: "<script>" }],
    ]) {
      const r = await owner.client.rpc("save_program_structure", { p_version: draft, p_structure: [{ days: [{ day_index: 0, circuits, exercises: [{ exercise_id: squat }] }] }] });
      expect(r.error?.message).toContain("invalid_circuits");
    }
  });

  it("Kunde speichert Zirkel-Ergebnis an der eigenen Session; ungültige Ergebnisse werden abgewiesen", async () => {
    const id = randomUUID();
    const result = { key: "A", mode: "amrap", rounds_completed: 5, extra_exercises: 2, total_seconds: 720, round_seconds: [130, 140, 145, 150, 155] };
    const ins = await client.client.from("workout_sessions").insert({ id, organization_id: org, client_id: clientRow, title: "AMRAP", circuit_results: [result] });
    expect(ins.error).toBeNull();
    const bad = await client.client.from("workout_sessions").update({ circuit_results: [{ ...result, rounds_completed: -1 }] }).eq("id", id);
    expect(bad.error).not.toBeNull();
    const bad2 = await client.client.from("workout_sessions").update({ circuit_results: { a: 1 } }).eq("id", id);
    expect(bad2.error).not.toBeNull();
    // Coach sieht das Ergebnis, fremde Nutzer nicht
    const coachView = await owner.client.from("workout_sessions").select("circuit_results").eq("id", id).single();
    expect(coachView.data?.circuit_results).toEqual([result]);
    expect((await other.client.from("workout_sessions").select("id").eq("id", id)).data).toEqual([]);
  });
});

describe("Eigene Zirkel (client_circuits)", () => {
  const exercises = () => [{ exercise_id: squat, reps: 12, seconds: null }, { exercise_id: pushup, reps: null, seconds: 40 }];

  it("Kunde legt eigenen Zirkel an, Coach sieht ihn, fremde Nutzer nicht", async () => {
    const id = randomUUID();
    const ins = await client.client.from("client_circuits").insert({ id, organization_id: org, client_id: clientRow, created_by: client.id, name: "Bauch", config: amrap, exercises: exercises() });
    expect(ins.error).toBeNull();
    expect((await owner.client.from("client_circuits").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await other.client.from("client_circuits").select("id").eq("id", id)).data).toHaveLength(0);
    // Coach darf nicht ändern oder löschen
    await owner.client.from("client_circuits").update({ name: "Coach" }).eq("id", id);
    await owner.client.from("client_circuits").delete().eq("id", id);
    expect((await admin().from("client_circuits").select("name").eq("id", id).single()).data!.name).toBe("Bauch");
    expect((await client.client.from("client_circuits").update({ name: "Core" }).eq("id", id)).error).toBeNull();
    expect((await client.client.from("client_circuits").delete().eq("id", id)).error).toBeNull();
    expect((await admin().from("client_circuits").select("id").eq("id", id)).data).toHaveLength(0);
  });

  it("weist ungültige Inhalte und fremde Kunden ab", async () => {
    const base = { organization_id: org, client_id: clientRow, created_by: client.id, name: "X", config: amrap };
    for (const bad of [
      { exercises: [exercises()[0]] },
      { exercises: [{ ...exercises()[0], reps: 12, seconds: 30 }, exercises()[1]] },
      { exercises: [{ ...exercises()[0], extra: "<script>" }, exercises()[1]] },
      { exercises: exercises(), config: { ...amrap, key: "B" } },
      { exercises: exercises(), config: { ...amrap, time_cap_s: null } },
    ]) {
      const r = await client.client.from("client_circuits").insert({ id: randomUUID(), ...base, ...bad });
      expect(r.error).not.toBeNull();
    }
    const foreign = await other.client.from("client_circuits").insert({ id: randomUUID(), ...base, created_by: other.id, exercises: exercises() });
    expect(foreign.error).not.toBeNull();
  });
});
