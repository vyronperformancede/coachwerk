import { describe, expect, it } from "vitest";
import { checkEnv } from "./env-check.mjs";

const base = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-xxxxxxxxxxxxxxxx",
  SUPABASE_SERVICE_ROLE_KEY: "service-key-yyyyyyyyyyyyyy",
  NEXT_PUBLIC_SITE_URL: "https://coachwerk.vyronshop.de",
  CRON_SECRET: "a".repeat(64),
  SMTP_HOST: "smtp.example.invalid",
  MAIL_FROM: "x <no-reply@example.invalid>",
};
const errors = (env: Record<string, string>, production = true) =>
  checkEnv(env, { production }).filter((f) => f.level === "error").map((f) => f.key);

describe("checkEnv", () => {
  it("akzeptiert eine vollständige Produktionsumgebung", () => {
    expect(errors(base)).toEqual([]);
  });
  it("meldet fehlende Pflichtwerte und kurzes Cron-Secret", () => {
    expect(errors({ ...base, CRON_SECRET: "kurz", SUPABASE_SERVICE_ROLE_KEY: "" })).toEqual(
      expect.arrayContaining(["CRON_SECRET", "SUPABASE_SERVICE_ROLE_KEY"]),
    );
  });
  it("verlangt https in Produktion, nicht lokal", () => {
    const env = { ...base, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" };
    expect(errors(env)).toContain("NEXT_PUBLIC_SITE_URL");
    expect(errors(env, false)).not.toContain("NEXT_PUBLIC_SITE_URL");
  });
  it("lehnt Stripe-Live-Schlüssel ohne Freigabe ab", () => {
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_live_123" })).toContain("STRIPE_SECRET_KEY");
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_test_123", STRIPE_WEBHOOK_SECRET: "whsec_x" })).toEqual([]);
  });
  it("prüft Format von Webhook-Secret und Portal-Konfiguration", () => {
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_test_1", STRIPE_WEBHOOK_SECRET: "geheim" })).toContain("STRIPE_WEBHOOK_SECRET");
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_test_1", STRIPE_PORTAL_CONFIGURATION_ID: "xyz" })).toContain("STRIPE_PORTAL_CONFIGURATION_ID");
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_test_1", STRIPE_WEBHOOK_SECRET: "whsec_x", STRIPE_PORTAL_CONFIGURATION_ID: "bpc_1Abc" })).toEqual([]);
  });
  it("erkennt Modus-Mismatch und Geheimnisse mit NEXT_PUBLIC_", () => {
    expect(errors({ ...base, STRIPE_SECRET_KEY: "sk_test_1", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_1" })).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
    expect(errors({ ...base, NEXT_PUBLIC_SERVICE_ROLE_KEY: "x" })).toContain("NEXT_PUBLIC_SERVICE_ROLE_KEY");
  });
  it("verlangt VAPID-Schlüssel paarweise und Connect-Webhook-Secret", () => {
    expect(errors({ ...base, VAPID_PUBLIC_KEY: "x" })).toContain("VAPID_PRIVATE_KEY");
    expect(errors({ ...base, STRIPE_CONNECT_ENABLED: "true" })).toContain("STRIPE_CONNECT_WEBHOOK_SECRET");
  });
  it("gibt nie Werte aus", () => {
    const secret = "sk_live_GEHEIM";
    const text = JSON.stringify(checkEnv({ ...base, STRIPE_SECRET_KEY: secret }, { production: true }));
    expect(text).not.toContain("GEHEIM");
  });
});
