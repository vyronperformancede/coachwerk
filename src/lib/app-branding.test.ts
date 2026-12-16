import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-for-unit-tests-123456";
});
const { allowedOnCustomDomain, normalizeDomain, parseAppBranding } = await import("./app-branding");

describe("normalizeDomain", () => {
  it("bereinigt Eingaben", () => {
    expect(normalizeDomain(" https://App.Coach-Max.de/kunde ")).toBe("app.coach-max.de");
    expect(normalizeDomain("coach.de.")).toBe("coach.de");
  });
  it("lehnt ungültige und Plattform-Domains ab", () => {
    for (const d of ["", "localhost", "foo", "a_b.de", "x.a-i-1.de", "a-i-1.de", "my.vercel.app", "-x.de", "a..de"]) expect(normalizeDomain(d), d).toBeNull();
  });
});

describe("parseAppBranding", () => {
  const id = "11111111-1111-1111-1111-111111111111";
  it("nutzt den Firmennamen, wenn kein App-Name gesetzt ist, und verwirft ungültige Werte", () => {
    const b = parseAppBranding({ id, slug: "max", name: "Max Coaching", app_name: null, accent_color: "red", app_icon_path: "../x", logo_path: null, custom_domain: null })!;
    expect(b).toMatchObject({ orgId: id, appName: "Max Coaching", accent: null, iconPath: null, logoUrl: null });
  });
  it("liefert null ohne Daten", () => {
    expect(parseAppBranding(null)).toBeNull();
    expect(parseAppBranding({ id })).toBeNull();
  });
});

describe("allowedOnCustomDomain", () => {
  it("erlaubt Kunden-App, Anmeldung und Rechtstexte, nicht Coach-Portal oder Admin", () => {
    for (const p of ["/kunde", "/kunde/training", "/login", "/einladung/abc", "/auth/confirm", "/impressum", "/api/health"]) expect(allowedOnCustomDomain(p), p).toBe(true);
    for (const p of ["/app", "/admin", "/preise", "/registrieren", "/kundeX", "/coach/max"]) expect(allowedOnCustomDomain(p), p).toBe(false);
  });
});
