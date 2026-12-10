import { describe, expect, it } from "vitest";
import { pickClientIp } from "./ip";

describe("pickClientIp", () => {
  it("nimmt den vom vertrauenswürdigen Proxy angehängten Eintrag, nicht den vom Client gesetzten", () => {
    expect(pickClientIp("1.1.1.1, 203.0.113.5", null, 1)).toBe("203.0.113.5");
    expect(pickClientIp("203.0.113.5", null, 1)).toBe("203.0.113.5");
    expect(pickClientIp("6.6.6.6, 203.0.113.5, 10.0.0.1", null, 2)).toBe("203.0.113.5");
  });
  it("fällt auf x-real-ip zurück und verwirft ungültige Werte", () => {
    expect(pickClientIp(null, "198.51.100.7", 1)).toBe("198.51.100.7");
    expect(pickClientIp("<script>", null, 1)).toBe("unknown");
    expect(pickClientIp(null, null, 1)).toBe("unknown");
    expect(pickClientIp("2001:db8::1", null, 1)).toBe("2001:db8::1");
  });
  it("ohne Proxy (0 Hops) keine Header-Auswertung; ungültige Konfiguration → 1", () => {
    expect(pickClientIp("1.1.1.1", "2.2.2.2", 0)).toBe("unknown");
    expect(pickClientIp("1.1.1.1, 9.9.9.9", null, Number.NaN)).toBe("9.9.9.9");
  });
});
