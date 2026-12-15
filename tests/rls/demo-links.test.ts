import { describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Konto als Demo kennzeichnen (app_metadata, nur Service-Role) und JWT erneuern. */
async function makeDemo(u: TestUser) {
  const { error } = await admin().auth.admin.updateUserById(u.id, { app_metadata: { demo: true } });
  if (error) throw error;
  const { error: rErr } = await u.client.auth.refreshSession();
  if (rErr) throw rErr;
}

describe("Demo-Zugang per Link", () => {
  it("Demo-Links: nur Plattform-Admins lesen, niemand schreibt per Client", async () => {
    const user = await createUser("demo-link-user");
    const sa = await createSuperAdmin("demo-link-admin");
    const row = { role: "coach", token_hash: "a".repeat(64) };
    expect((await user.client.from("demo_access_links").insert(row)).error).not.toBeNull();
    expect((await sa.client.from("demo_access_links").insert(row)).error).not.toBeNull();
    const { data, error } = await admin().from("demo_access_links").insert({ ...row, token_hash: "b".repeat(64), revoked_at: new Date().toISOString() }).select("id").single();
    expect(error).toBeNull();
    expect((await user.client.from("demo_access_links").select("id").eq("id", data!.id)).data ?? []).toEqual([]);
    expect((await sa.client.from("demo_access_links").select("id").eq("id", data!.id)).data).toHaveLength(1);
    // höchstens ein aktiver Link je Rolle
    const first = await admin().from("demo_access_links").insert({ ...row, role: "self", token_hash: "c".repeat(64) }).select("id").maybeSingle();
    expect((await admin().from("demo_access_links").insert({ ...row, role: "self", token_hash: "e".repeat(64) })).error).not.toBeNull();
    await admin().from("demo_access_links").delete().in("id", [data!.id, first.data?.id].filter((x): x is string => Boolean(x)));
  });

  it("Demo-Sitzungen erzeugen keine Wirkung nach außen; normale Konten unverändert", async () => {
    const demo = await createUser("demo-coach");
    const org = (await demo.client.rpc("create_organization", { p_name: "Demo Wirkung", p_slug: slug("demo-w") })).data as string;
    expect(org).toBeTruthy();
    await makeDemo(demo);

    const ticket = { p_org: org, p_category: "question", p_priority: "normal", p_subject: "Synthetische Frage", p_body: "Text" };
    expect((await demo.client.rpc("create_support_ticket", ticket)).error?.message).toContain("demo_readonly");
    expect((await demo.client.from("invitations").insert({ organization_id: org, email: "x@test.coachwerk.invalid", role: "client", token_hash: "d".repeat(64), expires_at: new Date(Date.now() + 86_400_000).toISOString() })).error).not.toBeNull();
    expect((await demo.client.from("coach_sites").upsert({ organization_id: org, headline: "Defacement" })).error).not.toBeNull();

    // gewöhnliches Konto darf weiterhin Support-Tickets anlegen
    const normal = await createUser("demo-normal");
    const org2 = (await normal.client.rpc("create_organization", { p_name: "Normal", p_slug: slug("demo-n") })).data as string;
    expect((await normal.client.rpc("create_support_ticket", { ...ticket, p_org: org2 })).error).toBeNull();
  });

  it("keine E-Mails aus Demo-Organisationen", async () => {
    const owner = await createUser("demo-mail");
    const org = (await owner.client.rpc("create_organization", { p_name: "Demo Mail", p_slug: slug("demo-m") })).data as string;
    await admin().from("organizations").update({ is_demo: true }).eq("id", org);
    const { data } = await admin().from("email_outbox")
      .insert({ organization_id: org, to_email: "someone@test.coachwerk.invalid", subject_key: "emails.invitation.subject", body: "Synthetisch" })
      .select("status").single();
    expect(data?.status).toBe("cancelled");
    const normal = (await owner.client.rpc("create_organization", { p_name: "Normal Mail", p_slug: slug("demo-nm") })).data as string;
    const { data: ok } = await admin().from("email_outbox")
      .insert({ organization_id: normal, to_email: "someone@test.coachwerk.invalid", subject_key: "emails.invitation.subject", body: "Synthetisch" })
      .select("id, status").single();
    expect(ok?.status).toBe("pending");
    await admin().from("email_outbox").delete().eq("id", ok!.id);
  });
});

describe("Kurze Demo-Links", () => {
  it("ohne Token nur als Kurzlink erlaubt", async () => {
    expect((await admin().from("demo_access_links").insert({ role: "client", token_hash: null })).error).not.toBeNull();
    const { data, error } = await admin().from("demo_access_links").insert({ role: "client", short: true, token_hash: null, revoked_at: new Date().toISOString() }).select("id").single();
    expect(error).toBeNull();
    await admin().from("demo_access_links").delete().eq("id", data!.id);
  });
});
