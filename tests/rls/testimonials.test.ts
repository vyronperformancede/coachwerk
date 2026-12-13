import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

/** Erfolgsgeschichten: Kunde schreibt und willigt ein, Coach gibt frei (ohne Textänderung), öffentlich nur Veröffentlichtes. */
let owner: TestUser, coach: TestUser, staff: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, orgSlug: string, clientRow: string, otherRow: string, noAccountRow: string;

beforeAll(async () => {
  [owner, coach, staff, client, otherClient, foreignOwner] = await Promise.all(["ts-owner", "ts-coach", "ts-staff", "ts-client", "ts-client2", "ts-foreign"].map(createUser));
  orgSlug = slug("ts-a");
  org = (await owner.client.rpc("create_organization", { p_name: "Stimmen A", p_slug: orgSlug })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Stimmen B", p_slug: slug("ts-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label === "c1" ? "Lena" : "Max", last_name: "Muster", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  noAccountRow = randomUUID();
  await admin().from("clients").insert({ id: noAccountRow, organization_id: org, first_name: "Ohne", status: "active" });
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: org, user_id: staff.id, role: "staff" });
  expect((await admin().from("coach_sites").insert({ organization_id: org, published: true, headline: "Test", imprint: "Muster GmbH, Musterstraße 1, 12345 Musterstadt" })).error).toBeNull();
});

const body = "Seit dem Coaching trainiere ich regelmäßig und fühle mich deutlich fitter.";

describe("Erfolgsgeschichten", () => {
  it("zuständiger Coach bittet um eine Geschichte, der Kunde wird benachrichtigt; Kunden ohne Konto nicht", async () => {
    expect((await coach.client.rpc("request_testimonial", { p_client: clientRow })).data).toBe("requested");
    expect((await coach.client.rpc("request_testimonial", { p_client: clientRow })).data).toBe("recent");
    const { data: notes } = await client.client.from("notifications").select("type_key, link").eq("type_key", "testimonials.requested");
    expect(notes).toEqual([{ type_key: "testimonials.requested", link: "/kunde/erfolgsgeschichte" }]);
    expect((await owner.client.rpc("request_testimonial", { p_client: noAccountRow })).error?.message).toContain("no_account");
  });

  it("Mitarbeitende ohne Kundenzugriff, andere Kunden und fremde Organisationen können nicht anfragen", async () => {
    for (const u of [staff, otherClient, foreignOwner, client]) {
      expect((await u.client.rpc("request_testimonial", { p_client: clientRow })).error?.message).toContain("forbidden");
    }
  });

  it("Kunde schreibt nur mit Einwilligung; Anzeigename nach Wahl", async () => {
    expect((await client.client.rpc("submit_testimonial", { p_client: clientRow, p_body: body, p_name_mode: "first_initial", p_consent: false })).error?.message).toContain("consent_required");
    expect((await client.client.rpc("submit_testimonial", { p_client: clientRow, p_body: "zu kurz", p_name_mode: "first", p_consent: true })).error?.message).toContain("invalid_body");
    expect((await client.client.rpc("submit_testimonial", { p_client: clientRow, p_body: body, p_name_mode: "first_initial", p_consent: true })).error).toBeNull();
    const { data } = await client.client.from("client_testimonials").select("status, display_name, body").eq("client_id", clientRow).single();
    expect(data).toEqual({ status: "pending", display_name: "Lena M.", body });
    expect((await otherClient.client.rpc("submit_testimonial", { p_client: clientRow, p_body: body, p_name_mode: "first", p_consent: true })).error?.message).toContain("forbidden");
  });

  it("kein direktes Schreiben; der Coach kann den Text nicht ändern", async () => {
    expect((await owner.client.from("client_testimonials").update({ body: "Geänderter Text von der Trainerin, der viel besser klingt." }).eq("client_id", clientRow).select("id")).data ?? []).toEqual([]);
    expect((await client.client.from("client_testimonials").update({ status: "published" }).eq("client_id", clientRow).select("id")).data ?? []).toEqual([]);
    expect((await client.client.from("client_testimonials").insert({ organization_id: org, client_id: otherRow, status: "published", body, name_mode: "first", consent_at: new Date().toISOString(), submitted_at: new Date().toISOString() })).error).not.toBeNull();
  });

  it("öffentlich erst nach Freigabe durch die Inhaberin; Anfragen und fremde Daten bleiben unsichtbar", async () => {
    expect((await anon().rpc("public_coach_testimonials", { p_slug: orgSlug })).data).toEqual([]);
    const { data: row } = await owner.client.from("client_testimonials").select("id").eq("client_id", clientRow).single();
    expect((await coach.client.rpc("set_testimonial_status", { p_id: row!.id, p_status: "published" })).error?.message).toContain("forbidden");
    expect((await owner.client.rpc("set_testimonial_status", { p_id: row!.id, p_status: "published" })).error).toBeNull();
    const pub = (await anon().rpc("public_coach_testimonials", { p_slug: orgSlug })).data as { display_name: string; body: string }[];
    expect(pub.map((p) => [p.display_name, p.body])).toEqual([["Lena M.", body]]);
    expect(Object.keys(pub[0]).sort()).toEqual(["body", "display_name", "published_at"]);
    for (const u of [otherClient, foreignOwner, staff]) {
      expect((await u.client.from("client_testimonials").select("id").eq("client_id", clientRow)).data ?? []).toEqual([]);
    }
  });

  it("Änderung durch den Kunden nimmt die Veröffentlichung zurück; Zurückziehen löscht", async () => {
    await client.client.rpc("submit_testimonial", { p_client: clientRow, p_body: `${body} Danke!`, p_name_mode: "anonymous", p_consent: true });
    expect((await anon().rpc("public_coach_testimonials", { p_slug: orgSlug })).data).toEqual([]);
    expect((await client.client.rpc("withdraw_testimonial", { p_client: clientRow })).error).toBeNull();
    expect((await owner.client.from("client_testimonials").select("id").eq("client_id", clientRow)).data).toEqual([]);
  });
});
