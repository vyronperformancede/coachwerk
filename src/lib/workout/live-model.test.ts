import { describe, expect, it } from "vitest";
import { exercisesFromDay, finishLive, toLiveSync, type LiveState } from "./live-model";
import { liveSyncSchema } from "@/lib/validation/live";

const tracker = (id: string) => ({
  id, assignment_id: null, workout_day_id: null, title: "x", status: "in_progress" as const, started_at: "2026-12-10T10:00:00.000Z", finished_at: null,
  paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "", exercises: [], deletedSetIds: [], updatedAt: 0, syncedAt: null,
});

describe("Live-Modus", () => {
  const day = { key: "d", label: "Tag A", exercises: [{ planned_id: "11111111-1111-4111-8111-111111111111", exercise_id: null, name: "Kniebeuge", measure: "reps_weight", group_key: "", rest_seconds: 120, target: "3 × 5", notes: "", set_type: "work" as const, sets: 3, warmup_sets: 1, reps: 5, weight_kg: 80, duration_seconds: null, distance_m: null }] };
  it("übernimmt Plan-Vorgaben als Startwerte", () => {
    const ex = exercisesFromDay(day);
    expect(ex[0].sets.map((s) => [s.set_type, s.weight_kg, s.reps])).toEqual([["warmup", null, null], ["work", 80, 5], ["work", 80, 5], ["work", 80, 5]]);
  });
  it("schließt Athleten je nach erledigten Sätzen ab und erzeugt gültiges Sync-Format", () => {
    const a = { ...tracker("22222222-2222-4222-8222-222222222222"), exercises: exercisesFromDay(day) };
    a.exercises[0].sets[1] = { ...a.exercises[0].sets[1], completed: true, completed_at: "2026-12-10T10:05:00.000Z" };
    const state: LiveState = {
      id: "33333333-3333-4333-8333-333333333333", title: "PT", status: "in_progress", started_at: "2026-12-10T10:00:00.000Z", finished_at: null, notes: "", group_id: null,
      athletes: [
        { client_id: "44444444-4444-4444-8444-444444444444", name: "A", tracker: a },
        { client_id: "55555555-5555-4555-8555-555555555555", name: "B", tracker: tracker("66666666-6666-4666-8666-666666666666") },
      ], updatedAt: 0, syncedAt: null,
    };
    const done = finishLive(state, "completed", "2026-12-10T11:00:00.000Z");
    expect(done.athletes.map((x) => x.tracker.status)).toEqual(["completed", "abandoned"]);
    const sync = toLiveSync(done);
    expect(liveSyncSchema.safeParse(sync).success).toBe(true);
    expect(sync.athletes[0].sync.sets).toHaveLength(4);
    expect(sync.athletes[0].sync.session.title).toBe("PT");
  });
});
