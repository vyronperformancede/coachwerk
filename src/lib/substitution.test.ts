import { describe, expect, it } from "vitest";
import { substitutionStatus } from "./substitution";

describe("substitutionStatus", () => {
  const s = { starts_at: "2026-12-20T00:00:00Z", ends_at: "2027-01-04T00:00:00Z", cancelled_at: null };
  it("geplant, laufend, beendet (Ende exklusiv)", () => {
    expect(substitutionStatus(s, Date.parse("2026-12-19T23:59:59Z"))).toBe("planned");
    expect(substitutionStatus(s, Date.parse("2026-12-20T00:00:00Z"))).toBe("active");
    expect(substitutionStatus(s, Date.parse("2027-01-03T23:59:59Z"))).toBe("active");
    expect(substitutionStatus(s, Date.parse("2027-01-04T00:00:00Z"))).toBe("ended");
  });
  it("storniert hat Vorrang", () => {
    expect(substitutionStatus({ ...s, cancelled_at: "2026-12-01T00:00:00Z" }, Date.parse("2026-12-25T00:00:00Z"))).toBe("cancelled");
  });
});
