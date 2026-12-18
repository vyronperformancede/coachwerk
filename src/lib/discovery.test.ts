import { describe, expect, it } from "vitest";
import { CLIENT_DISCOVERIES, COACH_DISCOVERIES, pickDiscoveries } from "./discovery";

const base = { features: new Set(["nutrition"]), flags: new Set<string>(), personal: true, used: new Set<string>(), dismissed: [] as string[], day: 0 };

describe("pickDiscoveries", () => {
  it("lässt genutzte, nicht im Tarif enthaltene und abgeschaltete Funktionen weg", () => {
    const keys = pickDiscoveries(CLIENT_DISCOVERIES, { ...base, features: new Set(), used: new Set(["photos"]) }).map((i) => i.key);
    expect(keys).not.toContain("photos");
    expect(keys).not.toContain("mealPhotos");
    expect(keys).not.toContain("recovery");
    expect(keys).toContain("habits");
  });
  it("rotiert den Start je Tag", () => {
    const a = pickDiscoveries(CLIENT_DISCOVERIES, base)[0].key;
    const b = pickDiscoveries(CLIENT_DISCOVERIES, { ...base, day: 1 })[0].key;
    expect(a).not.toBe(b);
  });
  it("prüft Rechte im Team", () => {
    const keys = pickDiscoveries(COACH_DISCOVERIES, { ...base, personal: false, features: new Set(["crm", "team"]), permissions: new Set(["messages.use"]) }).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["communication", "challenges", "substitution"]));
    expect(keys).not.toContain("checkins");
    expect(keys).not.toContain("leadQuiz");
  });
  it("leer, wenn alles genutzt ist", () => {
    expect(pickDiscoveries(COACH_DISCOVERIES, { ...base, used: new Set(COACH_DISCOVERIES.map((i) => i.key)) })).toEqual([]);
  });
});
