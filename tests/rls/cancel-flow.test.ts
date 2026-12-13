import { beforeAll, describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Kündigungsgründe: nur der Super-Admin liest sie; niemand schreibt direkt. */
let owner: TestUser, superAdmin: TestUser;
let org: string;

beforeAll(async () => {
  owner = await createUser("cf-owner");
  superAdmin = await createSuperAdmin("cf-admin", { mfa: true });
  org = (await owner.client.rpc("create_organization", { p_name: "Kündigung A", p_slug: slug("cf-a") })).data as string;
  expect((await admin().from("subscription_cancellations").insert([
    { organization_id: org, audience: "coach", reason: "too_expensive", comment: "Gerade knapp bei Kasse", outcome: "cancelled" },
    { organization_id: org, audience: "coach", reason: null, outcome: "paused" },
  ])).error).toBeNull();
});

describe("Kündigungsgründe", () => {
  it("Inhaberin sieht keine Gründe und kann nichts eintragen", async () => {
    expect((await owner.client.from("subscription_cancellations").select("id")).data ?? []).toEqual([]);
    expect((await owner.client.from("subscription_cancellations").insert({ organization_id: org, audience: "coach", outcome: "cancelled" })).error).not.toBeNull();
    expect((await owner.client.rpc("cancellation_stats", { p_days: 90 })).error?.message).toContain("forbidden");
  });

  it("Super-Admin sieht die Auswertung", async () => {
    const { data, error } = await superAdmin.client.rpc("cancellation_stats", { p_days: 90 });
    expect(error).toBeNull();
    const d = data as { byReason: Record<string, number>; byOutcome: Record<string, number>; comments: { comment: string }[] };
    expect(d.byReason.too_expensive).toBeGreaterThanOrEqual(1);
    expect(d.byOutcome.paused).toBeGreaterThanOrEqual(1);
    expect(d.comments.some((c) => c.comment === "Gerade knapp bei Kasse")).toBe(true);
  });

  it("Rückhol- und Pausenfelder des Abos sind für die Organisation nicht direkt änderbar", async () => {
    const upd = await owner.client.from("subscriptions").update({ retention_offer_used_at: null, pause_until: null }).eq("organization_id", org).select("organization_id");
    expect(upd.data ?? []).toEqual([]);
  });
});
