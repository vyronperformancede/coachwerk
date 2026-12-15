import { describe, expect, it } from "vitest";
import { exerciseName, snapshotExerciseName } from "./exercise-name";

const squat = { name_de: "Kniebeuge (Langhantel)", name_en: "Barbell Back Squat" };

describe("Übungsnamen", () => {
  it("zeigt Englisch für en und tr, Deutsch für de", () => {
    expect(exerciseName(squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(exerciseName(squat, "en")).toBe("Barbell Back Squat");
    expect(exerciseName(squat, "tr")).toBe("Barbell Back Squat");
    expect(exerciseName({ name_de: "Eigene Übung", name_en: null }, "en")).toBe("Eigene Übung");
    expect(exerciseName(null, "en")).toBe("–");
  });
  it("übersetzt Schnappschüsse nur, wenn sie dem deutschen Namen entsprechen", () => {
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", squat, "en")).toBe("Barbell Back Squat");
    expect(snapshotExerciseName("Meine Kniebeuge", squat, "en")).toBe("Meine Kniebeuge");
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(snapshotExerciseName("Barbell Back Squat", squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", null, "en")).toBe("Kniebeuge (Langhantel)");
  });
});
