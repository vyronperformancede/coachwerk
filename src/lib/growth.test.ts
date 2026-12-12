import { describe, expect, it } from "vitest";
import { createTranslator } from "@/i18n/translate";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { normalizeReferralCode, parseSteps, trialReminderEmail } from "./growth";

const base = { kind: "coach" as const, trialEnd: "2026-12-19T10:00:00Z", site: "https://example.invalid/", product: "Produkt", date: "19.12.2026", referral: true };

describe("Empfehlungscode", () => {
  it("normalisiert und lehnt verwechselbare Zeichen ab", () => {
    expect(normalizeReferralCode(" abcd2345 ")).toBe("ABCD2345");
    expect(normalizeReferralCode("ABCD1234")).toBeNull(); // 1 ist ausgeschlossen
    expect(normalizeReferralCode("ABC")).toBeNull();
    expect(normalizeReferralCode(42)).toBeNull();
  });
});

describe("Checkliste", () => {
  it("ignoriert unbekannte Schritte", () => {
    expect(parseSteps([{ key: "profile", done: true }, { key: "x", done: true }, null, "y"])).toEqual([{ key: "profile", done: true }]);
    expect(parseSteps(null)).toEqual([]);
  });
});

describe("Erinnerungs-E-Mail", () => {
  const t = createTranslator(de);
  it("Tag 3 nennt offene Schritte, Links und Empfehlungstipp", () => {
    const { subjectKey, body } = trialReminderEmail(t, { ...base, stage: 3, steps: [{ key: "profile", done: true }, { key: "firstClient", done: false }, { key: "plan", done: false }] });
    expect(subjectKey).toBe("emails.trial.subject");
    expect(body).toContain("1 von 3");
    expect(body).toContain("– Ersten Kunden anlegen");
    expect(body).not.toContain("– Tarif wählen");
    expect(body).toContain("https://example.invalid/app/einstellungen/abo");
    expect(body).toContain("https://example.invalid/app/empfehlen");
    expect(body).not.toContain("{");
  });
  it("Tag 6 für Selbst-Tracker ohne Empfehlungstipp, alle Schritte erledigt", () => {
    const { body } = trialReminderEmail(createTranslator(en), { ...base, kind: "personal", stage: 6, referral: false, steps: [{ key: "workout", done: true }, { key: "plan", done: false }] });
    expect(body).toContain("ends on 19.12.2026");
    expect(body).toContain("https://example.invalid/kunde/abo");
    expect(body).toContain("completed all first steps");
    expect(body).not.toContain("empfehlen");
  });
});
