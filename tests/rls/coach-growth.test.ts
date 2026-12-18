import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** R3b: Warteliste, Kunden werben Kunden, Erfolgs-Galerie. */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
let owner: TestUser, client: TestUser, foreignOwner: TestUser;
let org: string, orgSlug: string, clientRow: string, foreignOrg: string;

beforeAll(async () => {
  [owner, client, foreignOwner] = await Promise.all(["cg-owner", "cg-client", "cg-foreign"].map(createUser));
  orgSlug = slug("cg-a");
  org = (await owner.client.rpc("create_organization", { p_name: "Wachstum A", p_slug: orgSlug })).data as string;
  foreignOrg = (await foreignOwner.client.rpc("create_organization", { p_name: "Wachstum B", p_slug: slug("cg-b") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Lea", last_name: "Beispiel", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
  await admin().from("coach_sites").upsert({ organization_id: org, published: true, imprint: "Test GmbH", waitlist_enabled: true, show_success_gallery: true });
});

describe("Warteliste", () => {
  it("Besucher trägt sich ein, doppelt nicht möglich, Platz wird gemeldet", async () => {
    const r = await anon().rpc("submit_site_waitlist", { p_slug: orgSlug, p_first_name: "Max", p_email: "max@test.invalid", p_goal: "Fit werden", p_privacy_consent: true });
    expect(r.error).toBeNull();
    expect(r.data).toBe(1);
    const again = await anon().rpc("submit_site_waitlist", { p_slug: orgSlug, p_first_name: "Max", p_email: "max@test.invalid", p_goal: "", p_privacy_consent: true });
    expect(again.error?.message).toContain("already_listed");
    const noConsent = await anon().rpc("submit_site_waitlist", { p_slug: orgSlug, p_first_name: "Eva", p_email: "eva@test.invalid", p_goal: "", p_privacy_consent: false });
    expect(noConsent.error).not.toBeNull();
    expect((await owner.client.from("leads").select("status, source").eq("organization_id", org)).data).toEqual([{ status: "waitlist", source: "waitlist" }]);
  });

  it("öffentliche Zusatzdaten zeigen Warteliste und Anzahl, aber keine Namen", async () => {
    const { data } = await anon().rpc("public_site_extras", { p_slug: orgSlug });
    const d = data as { waitlist: boolean; waitlist_count: number; gallery: unknown[] };
    expect(d.waitlist).toBe(true);
    expect(d.waitlist_count).toBe(1);
    expect(JSON.stringify(d)).not.toContain("max@test.invalid");
  });

  it("fremde Organisationen sehen die Einträge nicht", async () => {
    expect((await foreignOwner.client.from("leads").select("id").eq("organization_id", org)).data).toEqual([]);
  });
});

describe("Kunden werben Kunden", () => {
  it("ohne Programm gibt es keinen Code", async () => {
    expect((await client.client.rpc("my_client_referral", { p_create: true })).data).toBeNull();
  });

  it("nur Team mit leads.manage pflegt das Programm, Kunde nicht", async () => {
    expect((await client.client.from("client_referral_programs").insert({ organization_id: org, enabled: true, reward: "Shaker" })).error).not.toBeNull();
    expect((await foreignOwner.client.from("client_referral_programs").insert({ organization_id: org, enabled: true, reward: "Shaker" })).error).not.toBeNull();
    expect((await owner.client.from("client_referral_programs").insert({ organization_id: org, enabled: true, reward: null })).error).not.toBeNull();
    expect((await owner.client.from("client_referral_programs").insert({ organization_id: org, enabled: true, reward: "1 Monat gratis" })).error).toBeNull();
    expect((await client.client.from("client_referral_programs").select("reward")).data).toEqual([]);
  });

  it("Kunde bekommt eigenen Code, Kontaktanfrage mit Code wird zugeordnet", async () => {
    expect(((await client.client.rpc("my_client_referral", { p_create: false })).data as { code: string | null }).code).toBeNull();
    const { data } = await client.client.rpc("my_client_referral", { p_create: true });
    const r = data as { code: string; reward: string; invited: number };
    expect(r.code).toMatch(/^LEA-[A-Z0-9]{4}$/);
    expect(r.reward).toBe("1 Monat gratis");
    const again = (await client.client.rpc("my_client_referral", { p_create: true })).data as { code: string };
    expect(again.code).toBe(r.code);
    await admin().from("coach_sites").update({ show_contact: true }).eq("organization_id", org);
    expect((await anon().rpc("submit_site_contact", { p_slug: orgSlug, p_first_name: "Tim", p_last_name: "", p_email: "tim@test.invalid", p_phone: "", p_message: "Hallo", p_privacy_consent: true, p_ref: r.code.toLowerCase() })).error).toBeNull();
    const lead = (await owner.client.from("leads").select("id, referral_code_id").eq("email", "tim@test.invalid").single()).data!;
    expect(lead.referral_code_id).not.toBeNull();
    expect(((await client.client.rpc("my_client_referral", { p_create: true })).data as { invited: number }).invited).toBe(1);
    // Kunde sieht den Interessenten selbst nicht
    expect((await client.client.from("leads").select("id")).data).toEqual([]);
  });
});

describe("Erfolgs-Galerie", () => {
  it("nur mit Website-Freigabe sichtbar, Widerruf entfernt den Eintrag", async () => {
    const grant = (website: boolean) => client.client.rpc("grant_social_consent", {
      p_client: clientRow, p_photos: false, p_weight: false, p_strength: false, p_training: true, p_quote: "Beste Entscheidung!", p_name_mode: "first_initial", p_consent: true, p_website: website,
    });
    expect((await grant(false)).error).toBeNull();
    const gallery = async () => ((await anon().rpc("public_site_extras", { p_slug: orgSlug })).data as { gallery: { name?: string; quote?: string; kg?: number }[] }).gallery;
    expect(await gallery()).toEqual([]);
    expect((await grant(true)).error).toBeNull();
    const g = await gallery();
    expect(g).toHaveLength(1);
    expect(g[0].name).toBe("Lea B.");
    expect(g[0].quote).toBe("Beste Entscheidung!");
    expect(g[0].kg).toBeUndefined();
    expect((await client.client.rpc("withdraw_social_consent", { p_client: clientRow })).error).toBeNull();
    expect(await gallery()).toEqual([]);
  });

  it("Vorschau nur fürs eigene Team", async () => {
    expect((await owner.client.rpc("success_gallery_preview", { p_org: org })).error).toBeNull();
    expect((await foreignOwner.client.rpc("success_gallery_preview", { p_org: org })).error).not.toBeNull();
    expect((await foreignOwner.client.rpc("success_gallery_preview", { p_org: foreignOrg })).error).toBeNull();
  });
});
