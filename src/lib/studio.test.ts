import { describe, expect, it } from "vitest";
import { checkinPayload, parseCheckinPayload } from "./studio";

describe("Check-in-Payload", () => {
  const token = "a".repeat(16) + "B-_9".repeat(4);
  it("Rundreise und Handscanner-Eingabe", () => {
    expect(parseCheckinPayload(checkinPayload(token))).toBe(token);
    expect(parseCheckinPayload(`  ${token}\n`)).toBe(token);
  });
  it("lehnt fremde Inhalte ab", () => {
    expect(parseCheckinPayload("https://example.com")).toBeNull();
    expect(parseCheckinPayload("VYRON-CI:kurz")).toBeNull();
    expect(parseCheckinPayload("VYRON-CI:" + token + "x")).toBeNull();
  });
});
