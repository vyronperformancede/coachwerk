import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Coach-Branding der Kunden-App: nur mit Tariffunktion öffentlich; eigene Domain nur bestätigt + Schalter; Bestätigung geschützt. */
let owner: TestUser, client: TestUser, otherOwner: TestUser;
let org: string, other: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const flag = (on: boolean) => admin().from("feature_flags").update({ enabled: on }).eq("key", "module.custom_domains");
const domain = `app-${randomUUID().slice(0, 6)}.coach-test.de`;

beforeAll(async () => {
  [owner, client, otherOwner] = await Promise.all(["brand-owner", "brand-client", "brand-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Brand Coaching", p_slug: slug("brand") })).data as string;
  other = (await otherOwner.client.rpc("create_organization", { p_name: "Andere", p_slug: slug("brand2") })).data as string;
  await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: "Kunde", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["branding"] });
  // außerhalb des Testzeitraums (dort sind alle Funktionen frei): Standardtarif ohne „branding“
  const starter = (await admin().from("subscription_plans").select("id").eq("key", "starter").single()).data!.id;
  await admin().from("subscriptions").update({ status: "active", plan_id: starter }).in("organization_id", [org, other]);
});
afterAll(async () => { await flag(false); });

describe("app_branding", () => {
  it("liefert Name, Farbe und Icon nur mit Tariffunktion „branding“, auch anonym (Manifest)", async () => {
    const icon = `${org}/appicon-${randomUUID()}`;
    expect((await owner.client.from("organizations").update({ app_name: "Max Fit", accent_color: "#FF5500", app_icon_path: icon }).eq("id", org)).error).toBeNull();
    const b = (await anon().rpc("app_branding", { p_org: org })).data as Record<string, unknown>;
    expect(b).toMatchObject({ id: org, app_name: "Max Fit", accent_color: "#FF5500", app_icon_path: icon, custom_domain: null });
    expect((await client.client.rpc("app_branding", { p_org: org })).data).not.toBeNull();
    // ohne Funktion: nichts
    await admin().from("organizations").update({ app_name: "Nope" }).eq("id", other);
    expect((await anon().rpc("app_branding", { p_org: other })).data).toBeNull();
  });
  it("prüft App-Name und Icon-Pfad", async () => {
    expect((await owner.client.from("organizations").update({ app_name: "x" }).eq("id", org)).error).not.toBeNull();
    expect((await owner.client.from("organizations").update({ app_name: "a".repeat(31) }).eq("id", org)).error).not.toBeNull();
    expect((await owner.client.from("organizations").update({ app_icon_path: "../evil" }).eq("id", org)).error).not.toBeNull();
  });
  it("Kunden können das Branding nicht ändern", async () => {
    await client.client.from("organizations").update({ app_name: "Gehackt" }).eq("id", org);
    expect(((await admin().from("organizations").select("app_name").eq("id", org).single()).data!).app_name).toBe("Max Fit");
  });
});

describe("eigene Domain", () => {
  it("Plattform-Domains und ungültige Namen sind nicht erlaubt", async () => {
    for (const d of ["a-i-1.de", "x.a-i-1.de", "foo.vercel.app", "nicht gültig", "-a.de"]) {
      expect((await owner.client.from("organizations").update({ custom_domain: d }).eq("id", org)).error, d).not.toBeNull();
    }
  });
  it("Bestätigung setzt nur das System; Domainwechsel setzt sie zurück", async () => {
    expect((await owner.client.from("organizations").update({ custom_domain: domain }).eq("id", org)).error).toBeNull();
    expect((await owner.client.from("organizations").update({ custom_domain_verified_at: new Date().toISOString() }).eq("id", org)).error).not.toBeNull();
    await admin().from("organizations").update({ custom_domain_verified_at: new Date().toISOString() }).eq("id", org);
    // nicht verfügbar, solange der Schalter aus ist
    await flag(false);
    expect((await anon().rpc("app_branding_for_host", { p_host: domain })).data).toBeNull();
    await flag(true);
    const b = (await anon().rpc("app_branding_for_host", { p_host: domain.toUpperCase() })).data as Record<string, unknown>;
    expect(b).toMatchObject({ id: org, custom_domain: domain });
    // Wechsel → wieder unbestätigt
    expect((await owner.client.from("organizations").update({ custom_domain: `neu-${domain}` }).eq("id", org)).error).toBeNull();
    expect(((await admin().from("organizations").select("custom_domain_verified_at").eq("id", org).single()).data!).custom_domain_verified_at).toBeNull();
    expect((await anon().rpc("app_branding_for_host", { p_host: `neu-${domain}` })).data).toBeNull();
  });
  it("eine Domain gehört nur einer Organisation", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: other, extra_features: ["branding"] });
    const res = await otherOwner.client.from("organizations").update({ custom_domain: `neu-${domain}` }).eq("id", other);
    expect(res.error?.code).toBe("23505");
  });
  it("ohne Tariffunktion keine Auflösung, auch wenn bestätigt", async () => {
    await admin().from("organizations").update({ custom_domain_verified_at: new Date().toISOString() }).eq("id", org);
    expect((await anon().rpc("app_branding_for_host", { p_host: `neu-${domain}` })).data).not.toBeNull();
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: [] });
    expect((await anon().rpc("app_branding_for_host", { p_host: `neu-${domain}` })).data).toBeNull();
    expect((await anon().rpc("app_branding", { p_org: org })).data).toBeNull();
  });
  it("Schalterabfrage nur für angemeldete Nutzer", async () => {
    expect((await anon().rpc("custom_domains_enabled")).error).not.toBeNull();
    expect((await owner.client.rpc("custom_domains_enabled")).data).toBe(true);
  });
});
