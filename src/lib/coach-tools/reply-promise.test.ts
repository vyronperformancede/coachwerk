import { describe, expect, it } from "vitest";
import { replyLight } from "./reply-promise";

describe("Antwortzeit-Ampel", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  it("grün, gelb, rot nach Versprechen", () => {
    expect(replyLight("2026-12-18T10:00:00Z", 24, now)).toBe("ok");
    expect(replyLight("2026-12-17T22:00:00Z", 24, now)).toBe("soon");
    expect(replyLight("2026-12-17T11:00:00Z", 24, now)).toBe("late");
    expect(replyLight("2026-12-18T07:00:00Z", 4, now)).toBe("late");
  });
});
