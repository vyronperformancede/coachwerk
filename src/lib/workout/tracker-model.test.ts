import { describe, expect, it } from "vitest";
import { activeSeconds, applyRecords, estimate1rm, formatDuration, hasActivity, recordsBroken, sessionStats, startClock, toSyncPayload, type TrackerSet, type TrackerState } from "./tracker-model";
import { workoutSyncSchema } from "@/lib/validation/training";

const set = (p: Partial<TrackerSet>): TrackerSet => ({
  id: "00000000-0000-4000-8000-000000000001", set_type: "work", weight_kg: null, reps: null, rpe: null, rir: null,
  duration_seconds: null, distance_m: null, completed: true, completed_at: "2026-12-10T10:00:00.000Z", ...p,
});

describe("estimate1rm (Epley)", () => {
  it("rechnet wie die Datenbank", () => {
    expect(estimate1rm(100, 1)).toBe(100);
    expect(estimate1rm(100, 10)).toBe(133.3);
    expect(estimate1rm(100, 13)).toBeNull();
    expect(estimate1rm(null, 5)).toBeNull();
  });
});

describe("Rekorde", () => {
  it("erkennt neue Rekorde und ignoriert Aufwärmsätze", () => {
    expect(recordsBroken(set({ weight_kg: 100, reps: 5 }), { e1rm: 110, max_weight: 100, max_reps: 10 })).toEqual(["e1rm"]);
    expect(recordsBroken(set({ weight_kg: 200, reps: 5, set_type: "warmup" }), undefined)).toEqual([]);
    expect(recordsBroken(set({ weight_kg: 50, reps: 5, completed: false }), undefined)).toEqual([]);
  });
  it("schreibt bekannte Rekorde fort", () => {
    const k = applyRecords({}, "ex", set({ weight_kg: 100, reps: 5 }));
    expect(k.ex).toEqual({ e1rm: 116.7, max_weight: 100, max_reps: 5 });
    expect(recordsBroken(set({ weight_kg: 100, reps: 5 }), k.ex)).toEqual([]);
  });
});

const state: TrackerState = {
  id: "00000000-0000-4000-8000-0000000000aa", assignment_id: null, workout_day_id: null, title: "Oberkörper",
  status: "in_progress", started_at: "2026-12-10T10:00:00.000Z", finished_at: null, paused_seconds: 60, paused_at: null,
  perceived_exertion: null, notes: "", deletedSetIds: [], updatedAt: 0, syncedAt: null,
  exercises: [{
    key: "k", exercise_id: "00000000-0000-4000-8000-0000000000bb", name: "Bankdrücken", measure: "reps_weight", planned_exercise_id: null,
    group_key: "", rest_seconds: 90, target: "", notes: "", skipped: false,
    sets: [set({ set_type: "warmup", weight_kg: 40, reps: 10 }), set({ id: "00000000-0000-4000-8000-000000000002", weight_kg: 80, reps: 8 }), set({ id: "00000000-0000-4000-8000-000000000003", weight_kg: 80, reps: 6, completed: false })],
  }],
};

describe("Session", () => {
  it("berechnet Statistik ohne Aufwärm- und offene Sätze", () => {
    expect(sessionStats(state)).toEqual({ sets: 1, reps: 8, volume: 640 });
  });
  it("berechnet aktive Dauer ohne Pausen", () => {
    expect(activeSeconds(state, Date.parse("2026-12-10T10:30:00.000Z"))).toBe(1740);
    expect(formatDuration(1740)).toBe("29:00");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
  it("erzeugt ein gültiges Sync-Payload", () => {
    const p = toSyncPayload(state);
    expect(workoutSyncSchema.safeParse(p).success).toBe(true);
    expect(p.sets.map((s) => s.set_index)).toEqual([0, 1, 2]);
  });
  it("akzeptiert Zeitstempel aus der Datenbank (+00:00) nach Fortsetzen auf einem anderen Gerät", () => {
    const p = toSyncPayload({ ...state, started_at: "2026-12-10T10:00:00.123456+00:00", finished_at: "2026-12-10T11:00:00+00:00", status: "completed" });
    expect(workoutSyncSchema.safeParse(p).success).toBe(true);
  });
});

describe("Freies Training: Zeit startet erst mit Start oder erstem Satz", () => {
  const open = { ...state, not_started: true, paused_seconds: 0, exercises: state.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, completed: false, completed_at: null })) })) };
  it("zeigt vor dem Start 00:00", () => {
    expect(activeSeconds(open, Date.parse("2026-12-10T10:30:00Z"))).toBe(0);
  });
  it("erkennt Aktivität erst bei abgehaktem Satz oder laufendem Zirkel", () => {
    expect(hasActivity(open)).toBe(false);
    expect(hasActivity(state)).toBe(true);
    expect(hasActivity({ ...open, circuits: [{ key: "A", mode: "rounds", rounds: 3, rest_seconds: 60, cap_seconds: null, run: { started_at: 1 } as never, result: null } as never] })).toBe(true);
  });
  it("setzt beim Start den Startzeitpunkt neu", () => {
    const now = Date.parse("2026-12-10T10:30:00Z");
    const s = startClock(open, now);
    expect(s.not_started).toBe(false);
    expect(s.started_at).toBe("2026-12-10T10:30:00.000Z");
    expect(activeSeconds(s, now + 65_000)).toBe(65);
    // bereits gestartete Sessions bleiben unverändert
    expect(startClock(state, now)).toBe(state);
  });
  it("überträgt das lokale Merkmal nicht an den Server", () => {
    expect("not_started" in toSyncPayload(startClock(open)).session).toBe(false);
  });
});
