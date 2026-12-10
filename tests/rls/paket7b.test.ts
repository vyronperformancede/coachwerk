import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 7b: öffentliche Coach-Website (Veröffentlichungsregeln, Sichtbarkeit, Kontaktformular). */
let owner: TestUser, coach: TestUser, client: TestUser, outsider: TestUser;
let org: string, orgSlug: string, otherOrg: string, pkg: string, foreignPkg: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

beforeAll(async () => {
  [owner, coach, client, outsider] = await Promise.all(["p7b-owner", "p7b-coach", "p7b-client", "p7b-out"].map(createUser));
  orgSlug = slug("p7b");
  org = (await owner.client.rpc("create_organization", { p_name: "P7b", p_slug: orgSlug })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "P7b X", p_slug: slug("p7bx") })).data as string;
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: coach.id, role: "coach" },
    { organization_id: org, user_id: client.id, role: "client" },
  ]);
  pkg = randomUUID(); foreignPkg = randomUUID();
  await admin().from("coaching_packages").insert([
    { id: pkg, organization_id: org, name: "Premium", price_cents: 9900, billing: "monthly" },
    { id: foreignPkg, organization_id: otherOrg, name: "Fremd", price_cents: 100, billing: "monthly" },
  ]);
});

describe("Coach-Website", () => {
  it("nur Inhaber mit organization.manage pflegt die Seite; Kunden und Fremde sehen nichts", async () => {
    expect((await coach.client.from("coach_sites").insert({ organization_id: org, headline: "x" })).error).not.toBeNull();
    expect((await outsider.client.from("coach_sites").insert({ organization_id: org, headline: "x" })).error).not.toBeNull();
    expect((await owner.client.from("coach_sites").insert({ organization_id: org, headline: "Kraft", package_ids: [pkg], about: "Hallo" })).error).toBeNull();
    expect((await coach.client.from("coach_sites").select("headline").eq("organization_id", org).single()).data!.headline).toBe("Kraft");
    const cs = await client.client.from("coach_sites").select("organization_id"); expect(cs.error?.message ?? cs.data).toEqual([]);
    expect((await outsider.client.from("coach_sites").select("organization_id")).data).toEqual([]);
    expect((await owner.client.from("coach_sites").update({ package_ids: [foreignPkg] }).eq("organization_id", org)).error).not.toBeNull();
    expect((await owner.client.from("coach_sites").update({ photo_path: `${otherOrg}/photo-${randomUUID()}.webp` }).eq("organization_id", org)).error).not.toBeNull();
  });

  it("Veröffentlichen erst mit Impressum und bestätigten Qualifikationen; Entwurf ist öffentlich unsichtbar", async () => {
    expect((await anon().rpc("public_coach_site", { p_slug: orgSlug })).data).toBeNull();
    expect((await owner.client.from("coach_sites").update({ published: true }).eq("organization_id", org)).error?.message).toContain("site_incomplete");
    expect((await owner.client.from("coach_sites").update({ published: true, imprint: "Max Muster\nStraße 1", qualifications: ["B-Lizenz"] }).eq("organization_id", org)).error?.message).toContain("site_incomplete");
    expect((await owner.client.from("coach_sites").update({ published: true, imprint: "Max Muster\nStraße 1", qualifications: ["B-Lizenz"], qualifications_confirmed_at: new Date().toISOString(), show_prices: false }).eq("organization_id", org)).error).toBeNull();
    const site = (await anon().rpc("public_coach_site", { p_slug: orgSlug })).data as { headline: string; packages: { name: string; price_cents: number | null }[] };
    expect(site.headline).toBe("Kraft");
    expect(site.packages).toEqual([expect.objectContaining({ name: "Premium", price_cents: null })]);
  });

  it("Kontaktformular legt Interessenten an, verlangt Einwilligung und begrenzt Anfragen", async () => {
    const send = (email: string, consent = true) => anon().rpc("submit_site_contact", {
      p_slug: orgSlug, p_first_name: "Lea", p_last_name: "", p_email: email, p_phone: "", p_message: "Ich hätte gern ein Coaching.", p_privacy_consent: consent,
    });
    expect((await send("lea@example.com", false)).error?.message).toContain("consent_required");
    expect((await send("kein-mail")).error?.message).toContain("invalid_email");
    expect((await send("lea@example.com")).error).toBeNull();
    const { data: leads } = await admin().from("leads").select("source, answers, privacy_consent_at").eq("organization_id", org);
    expect(leads).toEqual([expect.objectContaining({ source: "website", answers: { message: "Ich hätte gern ein Coaching." } })]);
    expect(leads![0].privacy_consent_at).not.toBeNull();
    await send("lea@example.com"); await send("lea@example.com");
    expect((await send("lea@example.com")).error?.message).toContain("rate_limited");
    // Ausgeschaltetes Kontaktformular nimmt nichts an
    await owner.client.from("coach_sites").update({ show_contact: false }).eq("organization_id", org);
    expect((await send("neu@example.com")).error?.message).toContain("not_found");
  });
});
