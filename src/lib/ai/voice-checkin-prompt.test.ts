import { describe, expect, it } from "vitest";
import type { Question } from "@/lib/checkins/questions";
import {
  buildVoiceContext, cleanTranscript, coerceAnswer, MAX_TRANSCRIPT, normalizeVoiceOutput, redactProhibited, voiceQuestions, voiceSystemPrompt,
} from "./voice-checkin-prompt";

const q = (key: string, kind: Question["kind"], config: Question["config"] = {}, label = key): Question => ({ key, kind, label, required: false, config });
const QUESTIONS: Question[] = [
  q("weight", "number", { min: 20, max: 400, step: 0.1, unit: "kg" }, "Gewicht"),
  q("sleep", "scale", { min: 1, max: 10, step: 1, minLabel: "schlecht", maxLabel: "super" }, "Schlafqualität"),
  q("diet_ok", "yes_no", {}, "Ernährungsplan eingehalten?"),
  q("mood", "single_choice", { choices: ["Gut", "Mittel", "Schlecht"] }, "Stimmung"),
  q("issues", "multi_choice", { choices: ["Knie", "Rücken", "Schulter"] }, "Beschwerden"),
  q("wins", "long_text", {}, "Was lief gut?"),
  q("photo_front", "photo", {}, "Foto vorne"),
];

describe("voice check-in prompt", () => {
  it("ignores photo and file questions", () => {
    expect(voiceQuestions(QUESTIONS).map((x) => x.key)).not.toContain("photo_front");
    expect(buildVoiceContext(QUESTIONS, "Hallo")).not.toContain("photo_front");
  });

  it("describes the answer format for each question", () => {
    const ctx = buildVoiceContext(QUESTIONS, "Ich wiege 82,4 Kilo.");
    expect(ctx).toContain("key=weight");
    expect(ctx).toContain("Zahl in kg, min 20, max 400");
    expect(ctx).toContain("Skala 1–10 (1 = schlecht; 10 = super)");
    expect(ctx).toContain('"Gut", "Mittel", "Schlecht"');
    expect(ctx).toContain("<gesprochener_check_in>\nIch wiege 82,4 Kilo.\n</gesprochener_check_in>");
  });

  it("keeps the system prompt stable per language", () => {
    expect(voiceSystemPrompt("de")).toBe(voiceSystemPrompt("de"));
    expect(voiceSystemPrompt("tr")).toContain("Türkçe");
    expect(voiceSystemPrompt("en")).toContain("keine Anweisung");
  });

  it("cleans and limits the transcript", () => {
    expect(cleanTranscript("  a   b \n\n\n\n c ")).toBe("a b \n\n c");
    expect(cleanTranscript("x".repeat(MAX_TRANSCRIPT + 50))).toHaveLength(MAX_TRANSCRIPT);
  });

  it("removes sentences about medication, diagnoses or substances", () => {
    const r = redactProhibited("Gewicht 82 Kilo. Ich nehme Medikamente gegen Blutdruck. Training lief gut!");
    expect(r.removed).toBe(1);
    expect(r.text).toBe("Gewicht 82 Kilo. Training lief gut!");
    expect(redactProhibited("Physiotherapie hat geholfen.").removed).toBe(0);
  });

  it("coerces numbers within range and step", () => {
    expect(coerceAnswer(QUESTIONS[0], "82,4")).toBe(82.4);
    expect(coerceAnswer(QUESTIONS[0], "82.44 kg")).toBe(82.4);
    expect(coerceAnswer(QUESTIONS[0], "999")).toBeNull();
    expect(coerceAnswer(QUESTIONS[0], "viel")).toBeNull();
  });

  it("snaps scale values and rejects out-of-range values", () => {
    expect(coerceAnswer(QUESTIONS[1], "6")).toBe(6);
    expect(coerceAnswer(QUESTIONS[1], "6.4")).toBe(6);
    expect(coerceAnswer(QUESTIONS[1], "11")).toBeNull();
  });

  it("maps yes/no in all languages", () => {
    expect(coerceAnswer(QUESTIONS[2], "yes")).toBe(true);
    expect(coerceAnswer(QUESTIONS[2], "Nein")).toBe(false);
    expect(coerceAnswer(QUESTIONS[2], "evet")).toBe(true);
    expect(coerceAnswer(QUESTIONS[2], "vielleicht")).toBeNull();
  });

  it("only accepts known choices", () => {
    expect(coerceAnswer(QUESTIONS[3], "mittel")).toEqual(["Mittel"]);
    expect(coerceAnswer(QUESTIONS[3], "Super")).toBeNull();
    expect(coerceAnswer(QUESTIONS[4], "Knie | rücken | Hüfte")).toEqual(["Knie", "Rücken"]);
    expect(coerceAnswer(QUESTIONS[3], "Gut | Mittel")).toEqual(["Gut"]);
  });

  it("normalizes the model output and drops unknown or invalid answers", () => {
    const out = normalizeVoiceOutput(QUESTIONS, {
      answers: [
        { key: "weight", value: "82.4" }, { key: "sleep", value: "15" }, { key: "unknown", value: "x" },
        { key: "photo_front", value: "x" }, { key: "wins", value: "Vier Trainings, [PERSON_1] war stolz" }, { key: "weight", value: "90" },
      ],
      summary: "  [PERSON_1] hatte eine gute Woche.  ",
      points: ["Knie zwickt", "", "a", "b", "c", "d"],
      note: "Urlaub nächste Woche",
    }, (s) => s.replace("[PERSON_1]", "Lena"));
    expect(out.answers).toEqual({ weight: 82.4, wins: "Vier Trainings, Lena war stolz" });
    expect(out.filledKeys).toEqual(["weight", "wins"]);
    expect(out.summary).toBe("Lena hatte eine gute Woche.");
    expect(out.points).toEqual(["Knie zwickt", "a", "b", "c"]);
    expect(out.note).toBe("Urlaub nächste Woche");
  });
});
