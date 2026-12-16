import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Erfolgspost: Coach bittet um Freigabe, nur der Kunde wählt aus und willigt ein, Widerruf löscht und benachrichtigt. */
let owner: TestUser, coach: TestUser, staff: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser, selfUser: TestUser;
let org: string, clientRow: string, otherRow: string, noAccountRow: string, selfClientRow: string;

beforeAll(async () => {
  [owner, coach, staff, client, otherClient, foreignOwner, selfUser] = await Promise.all(["sp-owner", "sp-coach", "sp-staff", "sp-client", "sp-client2", "sp-foreign", "sp-self"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Erfolgspost A", p_slug: slug("sp-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Erfolgspost B", p_slug: slug("sp-b") });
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
  // Persönlicher Arbeitsbereich (Selbst-Tracker): keine Erfolgsposts
  const personal = randomUUID();
  await admin().from("organizations").insert({ id: personal, name: "Ich", slug: slug("sp-self"), kind: "personal" });
  selfClientRow = randomUUID();
  await admin().from("clients").insert({ id: selfClientRow, organization_id: personal, first_name: "Selbst", user_id: selfUser.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: personal, user_id: selfUser.id, role: "client" });
});

const grant = (u: TestUser, clientId: string, over: Record<string, unknown> = {}) => u.client.rpc("grant_social_consent", {
  p_client: clientId, p_photos: true, p_weight: true, p_strength: false, p_training: true, p_quote: "Bester Schritt meines Jahres!", p_name_mode: "first_initial", p_consent: true, ...over,
});

describe("Erfolgspost-Freigabe", () => {
  it("zuständiger Coach bittet um Freigabe, der Kunde wird benachrichtigt; ohne Konto nicht", async () => {
    expect((await coach.client.rpc("request_social_consent", { p_client: clientRow })).data).toBe("requested");
    expect((await coach.client.rpc("request_social_consent", { p_client: clientRow })).data).toBe("recent");
    const { data: notes } = await client.client.from("notifications").select("type_key, link").eq("type_key", "social_post.requested");
    expect(notes).toEqual([{ type_key: "social_post.requested", link: "/kunde/erfolgspost" }]);
    expect((await owner.client.rpc("request_social_consent", { p_client: noAccountRow })).error?.message).toContain("no_account");
  });

  it("ohne Kundenzugriff, als Kunde oder aus fremder Organisation keine Anfrage", async () => {
    for (const u of [staff, otherClient, foreignOwner, client]) {
      expect((await u.client.rpc("request_social_consent", { p_client: clientRow })).error?.message).toContain("forbidden");
    }
  });

  it("nur der Kunde selbst erteilt die Freigabe – nur mit Einwilligung und mindestens einer Angabe", async () => {
    expect((await grant(client, clientRow, { p_consent: false })).error?.message).toContain("consent_required");
    expect((await grant(client, clientRow, { p_photos: false, p_weight: false, p_training: false, p_quote: "" })).error?.message).toContain("nothing_selected");
    expect((await grant(client, clientRow, { p_quote: "<b>x</b>" })).error?.message).toContain("invalid_quote");
    expect((await grant(otherClient, clientRow)).error?.message).toContain("forbidden");
    expect((await grant(coach, clientRow)).error?.message).toContain("forbidden");
    expect((await grant(client, clientRow)).error).toBeNull();
    const { data } = await coach.client.from("client_social_consents").select("status, allow_photos, allow_weight, allow_strength, allow_training, display_name").eq("client_id", clientRow).single();
    expect(data).toEqual({ status: "granted", allow_photos: true, allow_weight: true, allow_strength: false, allow_training: true, display_name: "Lena M." });
    const { data: notes } = await coach.client.from("notifications").select("type_key, link").eq("type_key", "social_post.granted");
    expect(notes).toEqual([{ type_key: "social_post.granted", link: `/app/kunden/${clientRow}/erfolgspost` }]);
  });

  it("kein direktes Schreiben; Coach kann Auswahl und Zitat nicht ändern; Fremde sehen nichts", async () => {
    expect((await coach.client.from("client_social_consents").update({ allow_strength: true, quote: "Vom Coach geschrieben" }).eq("client_id", clientRow).select("id")).data ?? []).toEqual([]);
    expect((await client.client.from("client_social_consents").update({ allow_strength: true }).eq("client_id", clientRow).select("id")).data ?? []).toEqual([]);
    expect((await owner.client.from("client_social_consents").insert({ organization_id: org, client_id: otherRow, status: "granted", name_mode: "first", consent_at: new Date().toISOString() })).error).not.toBeNull();
    for (const u of [otherClient, foreignOwner, staff]) {
      expect((await u.client.from("client_social_consents").select("id").eq("client_id", clientRow)).data ?? []).toEqual([]);
    }
  });

  it("Selbst-Tracker im persönlichen Bereich können keine Freigabe erteilen", async () => {
    expect((await grant(selfUser, selfClientRow)).error?.message).toContain("forbidden");
  });

  it("Widerruf löscht sofort und benachrichtigt den anfragenden Coach", async () => {
    expect((await otherClient.client.rpc("withdraw_social_consent", { p_client: clientRow })).error?.message).toContain("forbidden");
    expect((await client.client.rpc("withdraw_social_consent", { p_client: clientRow })).error).toBeNull();
    expect((await owner.client.from("client_social_consents").select("id").eq("client_id", clientRow)).data).toEqual([]);
    const { data: notes } = await coach.client.from("notifications").select("type_key").eq("type_key", "social_post.withdrawn");
    expect(notes).toEqual([{ type_key: "social_post.withdrawn" }]);
  });
});
