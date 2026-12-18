import { describe, expect, it } from "vitest";
import { APNS_TOKEN_PATTERN, apnsEndpoint, apnsToken, isApnsEndpoint } from "./native";

describe("APNs-Token als Push-Abo", () => {
  it("baut und zerlegt die Pseudo-Adresse", () => {
    const token = "AB".repeat(32);
    const ep = apnsEndpoint(token);
    expect(isApnsEndpoint(ep)).toBe(true);
    expect(apnsToken(ep)).toBe(token.toLowerCase());
    expect(ep.length).toBeLessThanOrEqual(1000);
    expect(isApnsEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(false);
  });
  it("akzeptiert nur Hex-Token", () => {
    expect(APNS_TOKEN_PATTERN.test("a".repeat(64))).toBe(true);
    expect(APNS_TOKEN_PATTERN.test("../x")).toBe(false);
  });
});
