import { describe, expect, it } from "vitest";
import { API_KEY_PATTERN, generateApiKey, generateWebhookSecret, hashApiKey, signWebhook, verifyWebhook } from "./keys";
import { checkWebhookTarget, isPrivateAddress } from "./ssrf";

describe("API-Schlüssel", () => {
  it("erzeugt Schlüssel mit Präfix, nur der Hash wird gespeichert", () => {
    const k = generateApiKey("test");
    expect(k.key).toMatch(API_KEY_PATTERN);
    expect(k.key.startsWith(`${k.prefix}_`)).toBe(true);
    expect(k.prefix).toMatch(/^vyr_test_[A-Za-z0-9]{8}$/);
    expect(k.hash).toBe(hashApiKey(k.key));
    expect(generateApiKey("live").key).not.toBe(generateApiKey("live").key);
  });
});

describe("Webhook-Signatur", () => {
  it("signiert und prüft mit Zeitfenster", () => {
    const secret = generateWebhookSecret();
    expect(secret).toMatch(/^whsec_[A-Za-z0-9]{40}$/);
    const body = JSON.stringify({ type: "ping" });
    const h = signWebhook(secret, body, 1_700_000_000);
    expect(verifyWebhook(secret, body, h, 300, 1_700_000_100)).toBe(true);
    expect(verifyWebhook(secret, body + " ", h, 300, 1_700_000_100)).toBe(false);
    expect(verifyWebhook("whsec_other", body, h, 300, 1_700_000_100)).toBe(false);
    expect(verifyWebhook(secret, body, h, 300, 1_700_001_000)).toBe(false);
  });
});

describe("SSRF-Schutz", () => {
  it("erkennt private Adressen", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1", "0.0.0.0"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
  it("prüft Ziel-URLs inklusive DNS-Auflösung", async () => {
    const lookup = async (h: string) => (h === "intern.example.org" ? [{ address: "10.0.0.5" }] : [{ address: "93.184.215.14" }]);
    expect(await checkWebhookTarget("https://hooks.example.org/x", lookup)).toBeNull();
    expect(await checkWebhookTarget("http://hooks.example.org/x", lookup)).toBe("invalid_url");
    expect(await checkWebhookTarget("https://intern.example.org/x", lookup)).toBe("private");
    expect(await checkWebhookTarget("https://localhost/x", lookup)).toBe("private");
    expect(await checkWebhookTarget("https://169.254.169.254/latest", lookup)).toBe("private");
    expect(await checkWebhookTarget("https://hooks.example.org:8443/x", lookup)).toBe("port");
    expect(await checkWebhookTarget("https://user:pw@hooks.example.org/x", lookup)).toBe("invalid_url");
  });
});
