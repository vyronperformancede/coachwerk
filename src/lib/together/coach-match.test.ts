import { describe, expect, it } from "vitest";
import { rankCoaches, scoreCoach, type MatchListing } from "./coach-match";

const base: MatchListing = { organizationId: "a", name: "A", city: "Berlin", headline: null, bio: null, focusAreas: [], languages: [], formats: ["online"], locationText: null };

describe("Coach-Matching", () => {
  it("bevorzugt passenden Schwerpunkt, Sprache und Budget", () => {
    const fit = { ...base, organizationId: "fit", name: "Fit", focusAreas: ["Abnehmen ohne Hunger"], languages: ["Türkisch", "Deutsch"], priceFrom: 89, ratingAvg: 4.8 };
    const other = { ...base, organizationId: "o", name: "Other", focusAreas: ["Powerlifting"], languages: ["Englisch"], priceFrom: 250 };
    const r = rankCoaches([other, fit], { goal: "fatLoss", format: "online", language: "tr", budget: 100 });
    expect(r[0].listing.organizationId).toBe("fit");
    expect(r[0].reasons).toEqual(expect.arrayContaining(["goal", "language", "budget", "rating"]));
    expect(r[0].score).toBeGreaterThan(90);
    expect(r[1].score).toBeLessThan(50);
  });
  it("Vor Ort zählt Stadt und Hybrid", () => {
    const s = scoreCoach({ ...base, formats: ["hybrid"], locationText: "Studio in Köln-Ehrenfeld" }, { goal: "muscle", format: "in_person", language: "any", budget: 0, city: "köln" });
    expect(s.reasons).toEqual(expect.arrayContaining(["format", "city"]));
    const far = scoreCoach({ ...base, formats: ["online"] }, { goal: "muscle", format: "in_person", language: "any", budget: 0, city: "köln" });
    expect(far.score).toBeLessThan(s.score);
  });
});
