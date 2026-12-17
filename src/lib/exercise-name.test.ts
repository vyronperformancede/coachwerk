import { describe, expect, it } from "vitest";
import { exerciseName, exerciseSecondaryName, snapshotExerciseName, exerciseTexts } from "./exercise-name";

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

  it("zeigt Beschreibung und Ausführung in der Sprache der Oberfläche mit Rückfall", () => {
    const lib = {
      description: "Grundübung", instructions: ["Stange auflegen"], common_mistakes: ["Knie fallen ein"],
      description_en: "Compound exercise", instructions_en: ["Rest the bar"], common_mistakes_en: ["Knees caving in"],
      description_tr: "Temel egzersiz", instructions_tr: ["Barı yerleştir"], common_mistakes_tr: ["Dizlerin içe çökmesi"],
    };
    expect(exerciseTexts(lib, "de")).toEqual({ description: "Grundübung", instructions: ["Stange auflegen"], mistakes: ["Knie fallen ein"] });
    expect(exerciseTexts(lib, "en")).toEqual({ description: "Compound exercise", instructions: ["Rest the bar"], mistakes: ["Knees caving in"] });
    expect(exerciseTexts(lib, "tr")).toEqual({ description: "Temel egzersiz", instructions: ["Barı yerleştir"], mistakes: ["Dizlerin içe çökmesi"] });
    const enOnly = { ...lib, description_tr: null, instructions_tr: [], common_mistakes_tr: [] };
    expect(exerciseTexts(enOnly, "tr").instructions).toEqual(["Rest the bar"]);
    const custom = { description: "Meine Übung", instructions: ["Schritt"], common_mistakes: [], instructions_en: [], instructions_tr: [] };
    expect(exerciseTexts(custom, "tr")).toEqual({ description: "Meine Übung", instructions: ["Schritt"], mistakes: [] });
  });
});
