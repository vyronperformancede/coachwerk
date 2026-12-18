import { describe, expect, it } from "vitest";
import { daysLeft, leagueZone, nicknameValid, tierKey } from "./league";

describe("Wochen-Liga", () => {
  it("Zonen wie in der Datenbank", () => {
    expect(leagueZone(1, 10, 1, 40)).toBe("up");
    expect(leagueZone(1, 10, 5, 40)).toBe("stay");
    expect(leagueZone(2, 10, 2, 0)).toBe("down");
    expect(leagueZone(9, 10, 2, 10)).toBe("down");
    expect(leagueZone(9, 10, 1, 10)).toBe("stay");
    expect(leagueZone(4, 5, 3, 10)).toBe("stay");
  });
  it("Stufen und Spitznamen", () => {
    expect(tierKey(1)).toBe("bronze");
    expect(tierKey(5)).toBe("diamond");
    expect(tierKey(9)).toBe("diamond");
    expect(nicknameValid(" Jo ")).toBe(true);
    expect(nicknameValid("J")).toBe(false);
    expect(nicknameValid("<b>x</b>")).toBe(false);
  });
  it("Tage bis zur Wertung", () => {
    expect(daysLeft("2026-12-14", "2026-12-18")).toBe(3);
    expect(daysLeft("2026-12-14", "2026-12-20")).toBe(1);
  });
});
