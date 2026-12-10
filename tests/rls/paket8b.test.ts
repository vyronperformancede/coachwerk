import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 8b (§33): Video-/KI-/API-Limits, Zusatzpakete und Preisvarianten. */
let owner: TestUser, coach: TestUser;
let org: string, cl: string;

const addFile = (u: TestUser, purpose: "video_analysis" | "checkin", size: number) => {
  const id = randomUUID();
  return u.client.from("files").insert({
    id, organization_id: org, client_id: cl, uploaded_by: u.id, purpose, path: `${org}/${cl}/${purpose}/${id}.mp4`, mime_type: "video/mp4", size_bytes: size,
  });
};

beforeAll(async () => {
  [owner, coach] = await Promise.all(["p8b-owner", "p8b-coach"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P8b", p_slug: slug("p8b") })).data as string;
  cl = randomUUID();
  await admin().from("clients").insert({ id: cl, organization_id: org, first_name: "Kunde", status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" });
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, video_storage_mb: 1, storage_mb: 1000, extra_features: ["integrations"] });
});

describe("Videospeicher und Zusatzpakete", () => {
  it("Videolimit greift nur für Videodateien", async () => {
    expect((await addFile(owner, "video_analysis", 600_000)).error).toBeNull();
    const over = await addFile(owner, "video_analysis", 600_000);
    expect(over.error?.message).toContain("plan_limit_video");
    expect((await addFile(owner, "checkin", 600_000)).error).toBeNull();
  });

  it("Zusatzpaket erhöht Limits und Funktionen; abgelaufene Zuweisung zählt nicht", async () => {
    const addon = (await admin().from("plan_addons").insert({ key: `vid_${randomUUID().slice(0, 6)}`, name: "Video+", extra_video_storage_mb: 1, features: ["reports"] }).select("id").single()).data!;
    // Organisation kann sich kein Paket selbst zuweisen und sieht nicht zugewiesene Pakete nicht
    expect((await owner.client.from("organization_addons").insert({ organization_id: org, addon_id: addon.id })).error).not.toBeNull();
    expect((await owner.client.from("plan_addons").select("id").eq("id", addon.id)).data).toEqual([]);
    await admin().from("organization_addons").insert({ organization_id: org, addon_id: addon.id, quantity: 2 });
    await admin().from("organization_addons").insert({ organization_id: org, addon_id: addon.id, quantity: 5, starts_at: "2020-01-01", ends_at: "2020-02-01" });
    const ent = (await owner.client.rpc("my_entitlements", { p_org: org })).data as Record<string, unknown>;
    expect(ent.videoStorageMb).toBe(3);
    expect(ent.features).toContain("reports");
    expect((await addFile(owner, "video_analysis", 600_000)).error).toBeNull();
    expect((await owner.client.from("plan_addons").select("name").eq("id", addon.id)).data).toEqual([{ name: "Video+" }]);
    // Ein Coach ohne Abrechnungsrecht sieht keine Pakete
    expect((await coach.client.from("organization_addons").select("id")).data).toEqual([]);
  });
});

describe("Preisvarianten", () => {
  let planKey: string, legacyId: string;
  beforeAll(async () => {
    planKey = `t8b_${randomUUID().slice(0, 6)}`;
    const plan = (await admin().from("subscription_plans").insert({ key: planKey, name: "Test 8b", is_public: false }).select("id").single()).data!;
    const sfx = randomUUID().replace(/-/g, "").slice(0, 10);
    await admin().from("plan_prices").insert({ plan_id: plan.id, interval: "month", amount_cents: 1000, stripe_price_id: `price_std${sfx}` });
    // Stripe-Preis-ID darf nicht gleichzeitig Standardpreis sein
    expect((await admin().from("plan_price_variants").insert({ plan_id: plan.id, interval: "month", kind: "intro", label: "x", stripe_price_id: `price_std${sfx}` })).error).not.toBeNull();
    // Aktiv nur mit Betrag und Preis-ID
    expect((await admin().from("plan_price_variants").insert({ plan_id: plan.id, interval: "month", kind: "intro", label: "x", is_active: true })).error).not.toBeNull();
    await admin().from("plan_price_variants").insert({ plan_id: plan.id, interval: "month", kind: "intro", label: "Einführung", amount_cents: 500, stripe_price_id: `price_intro${sfx}`, is_active: true });
    legacyId = (await admin().from("plan_price_variants").insert({ plan_id: plan.id, interval: "month", kind: "legacy", label: "Alt", amount_cents: 700, stripe_price_id: `price_leg${sfx}`, is_active: true }).select("id").single()).data!.id;
  });

  it("Einführungspreis nur beim Erstabschluss, Bestandspreis nur nach Zuweisung", async () => {
    const price = async () => (await owner.client.rpc("checkout_price", { p_org: org, p_plan: planKey, p_interval: "month" })).data?.[0];
    expect((await price())?.variant).toBe("intro");
    expect((await owner.client.from("plan_price_variants").select("id")).data).toEqual([]);
    expect((await owner.client.from("organization_price_assignments").insert({ organization_id: org, variant_id: legacyId })).error).not.toBeNull();
    await admin().from("organization_price_assignments").insert({ organization_id: org, variant_id: legacyId });
    expect(await price()).toMatchObject({ variant: "legacy", amount_cents: 700 });
    await admin().from("organization_price_assignments").delete().eq("organization_id", org);
    await admin().from("subscriptions").update({ stripe_subscription_id: `sub_${randomUUID().slice(0, 8)}` }).eq("organization_id", org);
    expect(await price()).toMatchObject({ variant: "standard", amount_cents: 1000 });
    await admin().from("subscriptions").update({ stripe_subscription_id: null }).eq("organization_id", org);
    expect((await coach.client.rpc("checkout_price", { p_org: org, p_plan: planKey, p_interval: "month" })).error).not.toBeNull();
  });
});

describe("API-Tageslimit und KI-Kontingent", () => {
  it("API-Schlüssel wird nach Erreichen des Tageslimits abgewiesen", async () => {
    const hash = createHash("sha256").update(randomUUID()).digest("hex");
    const prefix = `vyr_test_${randomUUID().replace(/-/g, "").slice(0, 8)}`;
    await admin().from("api_keys").insert({ organization_id: org, name: "k", prefix, key_hash: hash, mode: "test", scopes: ["clients:read"] });
    await admin().from("organization_entitlement_overrides").update({ api_requests_day: 2 }).eq("organization_id", org);
    const auth = async () => (await admin().rpc("api_authenticate", { p_hash: hash })).data![0];
    expect((await auth()).allowed).toBe(true);
    await admin().from("api_request_logs").insert([1, 2].map(() => ({ organization_id: org, method: "GET", path: "/api/v1/clients", status: 200 })));
    expect(await auth()).toMatchObject({ allowed: false, reason: "daily_limit" });
    expect((await owner.client.rpc("api_authenticate", { p_hash: hash })).error).not.toBeNull();
  });

  it("KI-Kontingent wird gezählt und begrenzt; nur Systemprozesse", async () => {
    await admin().from("organization_entitlement_overrides").update({ ai_requests_month: 1 }).eq("organization_id", org);
    expect((await admin().rpc("ai_consume_quota", { p_org: org, p_feature: "draft_message" })).data).toBe(true);
    expect((await admin().rpc("ai_consume_quota", { p_org: org, p_feature: "draft_message" })).data).toBe(false);
    expect((await owner.client.rpc("ai_consume_quota", { p_org: org, p_feature: "draft_message" })).error).not.toBeNull();
    const ent = (await owner.client.rpc("my_entitlements", { p_org: org })).data as { usage: Record<string, number> };
    expect(ent.usage.aiRequestsMonth).toBe(1);
    expect(ent.usage.apiRequestsToday).toBe(2);
  });
});
