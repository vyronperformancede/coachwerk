import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("Service Worker", () => {
  it("Quelltext ist gültiges JavaScript", async () => {
    const src = await GET().text();
    expect(() => new Function(src)).not.toThrow();
    expect(src).toContain("CACHE_OFFLINE_TRAINER");
  });
});
