import { describe, expect, it } from "vitest";
import { parseLock, shouldLock } from "./app-lock";

describe("App-Sperre", () => {
  it("liest nur gültige Einstellungen des eigenen Kontos", () => {
    expect(parseLock(JSON.stringify({ on: true, after: 5, user: "u1" }), "u1")).toEqual({ on: true, after: 5, user: "u1" });
    expect(parseLock(JSON.stringify({ on: true, after: 5, user: "u2" }), "u1")).toBeNull();
    expect(parseLock(JSON.stringify({ on: true, after: 7, user: "u1" }), "u1")).toBeNull();
    expect(parseLock("kaputt", "u1")).toBeNull();
  });
  it("sperrt nach der eingestellten Zeit", () => {
    const s = { on: true, after: 5 as const, user: "u1" };
    expect(shouldLock(s, null, 1000)).toBe(true);
    expect(shouldLock(s, 0, 4 * 60_000)).toBe(false);
    expect(shouldLock(s, 0, 5 * 60_000)).toBe(true);
    expect(shouldLock({ ...s, after: 0 }, 1000, 1000)).toBe(true);
    expect(shouldLock(null, 0, 1e9)).toBe(false);
    expect(shouldLock(s, 1000, 1000, true)).toBe(true);
  });
});
