import { describe, expect, it } from "vitest";
import { parseUserAgent } from "./device-label";

describe("parseUserAgent", () => {
  it("erkennt gängige Browser und Systeme", () => {
    expect(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"))
      .toEqual({ browser: "Chrome", os: "Windows", kind: "desktop" });
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"))
      .toEqual({ browser: "Safari", os: "iOS", kind: "mobile" });
    expect(parseUserAgent("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"))
      .toEqual({ browser: "Chrome", os: "Android", kind: "tablet" });
    expect(parseUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"))
      .toEqual({ browser: "Edge", os: "macOS", kind: "desktop" });
    expect(parseUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"))
      .toEqual({ browser: "Firefox", os: "Linux", kind: "desktop" });
  });
  it("leer oder unbekannt bleibt leer", () => {
    expect(parseUserAgent(null)).toEqual({ browser: "", os: "", kind: "desktop" });
    expect(parseUserAgent("curl/8.0")).toEqual({ browser: "", os: "", kind: "desktop" });
  });
});

describe("parseUserAgent App", () => {
  it("erkennt die eigene iPhone-App", () => {
    expect(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 A-I-1-iOS").kind).toBe("app");
  });
});
