import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: vi.fn() }));
vi.mock("@/server/auth", () => ({ getSessionUser: vi.fn() }));

const { DEMO_TOKEN_RE, hashDemoToken, isDemoUser, newDemoToken } = await import("./demo");

describe("Demo-Zugang", () => {
  it("erkennt Demo-Konten nur am app_metadata-Kennzeichen", () => {
    expect(isDemoUser({ app_metadata: { demo: true } })).toBe(true);
    expect(isDemoUser({ app_metadata: { demo: "true" } })).toBe(false);
    expect(isDemoUser({ app_metadata: {} })).toBe(false);
    expect(isDemoUser(null)).toBe(false);
  });

  it("erzeugt unratbare Tokens im Linkformat und speichert nur den Hash", () => {
    const a = newDemoToken(), b = newDemoToken();
    expect(a).not.toBe(b);
    expect(DEMO_TOKEN_RE.test(a)).toBe(true);
    expect(hashDemoToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashDemoToken(a)).toBe(hashDemoToken(a));
    expect(DEMO_TOKEN_RE.test("../../etc")).toBe(false);
  });
});
