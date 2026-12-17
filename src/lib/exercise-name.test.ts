import { describe, expect, it } from "vitest";
import { exerciseName, exerciseSecondaryName, snapshotExerciseName } from "./exercise-name";

const squat = { name_de: "Kniebeuge (Langhantel)", name_en: "Barbell Back Squat", name_tr: "Halter ile Squat" };

describe("Übungsnamen", () => {
  it("zeigt Deutsch, Englisch oder Türkisch je nach Sprache", () => {
    expect(exerciseName(squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(exerciseName(squat, "en")).toBe("Barbell Back Squat");
    expect(exerciseName(squat, "tr")).toBe("Halter ile Squat");
    expect(exerciseName({ ...squat, name_tr: null }, "tr")).toBe("Barbell Back Squat");
    expect(exerciseName({ name_de: "Eigene Übung", name_en: null }, "en")).toBe("Eigene Übung");
    expect(exerciseName({ name_de: "Eigene Übung" }, "tr")).toBe("Eigene Übung");
    expect(exerciseName(null, "en")).toBe("–");
  });
  it("zeigt den Zweitnamen nur, wenn er sich unterscheidet", () => {
    expect(exerciseSecondaryName(squat, "de")).toBe("Barbell Back Squat");
    expect(exerciseSecondaryName(squat, "en")).toBe("Kniebeuge (Langhantel)");
    expect(exerciseSecondaryName(squat, "tr")).toBe("Barbell Back Squat");
    expect(exerciseSecondaryName({ name_de: "Eigene Übung" }, "tr")).toBeNull();
  });
  it("übersetzt Schnappschüsse nur, wenn sie einem Namen der Übung entsprechen", () => {
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", squat, "en")).toBe("Barbell Back Squat");
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", squat, "tr")).toBe("Halter ile Squat");
    expect(snapshotExerciseName("Halter ile Squat", squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(snapshotExerciseName("Meine Kniebeuge", squat, "en")).toBe("Meine Kniebeuge");
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(snapshotExerciseName("Barbell Back Squat", squat, "de")).toBe("Kniebeuge (Langhantel)");
    expect(snapshotExerciseName("Kniebeuge (Langhantel)", null, "en")).toBe("Kniebeuge (Langhantel)");
  });
});
