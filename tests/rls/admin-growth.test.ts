import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Admin-Wachstum: gezielte Banner, Wunschliste, Rückgewinnung, Partner-Bereich, A/B-Tests. */
let owner: TestUser, other: TestUser, superAdmin: TestUser;
let org: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

beforeAll(async () => {
  [owner, other, superAdmin] = await Promise.all([createUser("ag-owner"), createUser("ag-other"), createSuperAdmin("ag-admin")]);
  org = (await owner.client.rpc("create_organization", { p_name: "Wachstum A", p_slug: slug("ag-a") })).data as string;
});

describe("Gezielte Banner", () => {
  const ids: string[] = [];
  afterAll(async () => { await admin().from("system_banners").delete().in("id", ids); });
  it("nur Super-Admins legen Banner an", async () => {
    expect((await owner.client.from("system_banners").insert({ message: "x", audiences: ["coach"] })).error).not.toBeNull();
    for (const audiences of [["coach"], ["self"]]) {
      const id = randomUUID();
      ids.push(id);
      expect((await superAdmin.client.from("system_banners").insert({ id, message: `für ${audiences[0]}`, audiences })).error).toBeNull();
    }
  });
  it("Banner nur für passende Zielgruppe und nur für Mitglieder", async () => {
    const mine = (await owner.client.rpc("my_banners", { p_org: org })).data as { message: string }[];
    expect(mine.some((b) => b.message === "für coach")).toBe(true);
    expect(mine.some((b) => b.message === "für self")).toBe(false);
    expect((await other.client.rpc("my_banners", { p_org: org })).data).toEqual([]);
    expect((await owner.client.from("system_banners").select("id")).data).toEqual([]);
  });
});

describe("Wunschliste", () => {
  const wish = randomUUID();
  it("eigener Wunsch nur mit Status neu; für andere erst nach Freigabe sichtbar", async () => {
    expect((await owner.client.from("feature_wishes").insert({ id: randomUUID(), user_id: owner.id, audience: "coach", title: "Gleich offen", status: "open" })).error).not.toBeNull();
    expect((await owner.client.from("feature_wishes").insert({ id: randomUUID(), user_id: other.id, audience: "coach", title: "Fremder Name" })).error).not.toBeNull();
    expect((await owner.client.from("feature_wishes").insert({ id: wish, user_id: owner.id, audience: "coach", title: "Dunkelmodus bitte" })).error).toBeNull();
    expect((await other.client.from("feature_wishes").select("id").eq("id", wish)).data).toEqual([]);
    expect((await other.client.rpc("toggle_wish_vote", { p_wish: wish })).error?.code).toBe("P0002");
    // Nutzer können den Status nicht selbst ändern
    await owner.client.from("feature_wishes").update({ status: "open" }).eq("id", wish);
    expect((await admin().from("feature_wishes").select("status").eq("id", wish).single()).data?.status).toBe("new");
  });
  it("Admin gibt frei; Stimmen zählen per RPC, Titel bleibt geschützt", async () => {
    expect((await superAdmin.client.from("feature_wishes").update({ status: "open", title: "Geändert", votes: 99 }).eq("id", wish)).error).toBeNull();
    const row = (await admin().from("feature_wishes").select("status, title, votes").eq("id", wish).single()).data;
    expect(row).toEqual({ status: "open", title: "Dunkelmodus bitte", votes: 0 });
    expect((await other.client.rpc("toggle_wish_vote", { p_wish: wish })).data).toEqual({ voted: true, votes: 1 });
    expect((await other.client.rpc("toggle_wish_vote", { p_wish: wish })).data).toEqual({ voted: false, votes: 0 });
    expect((await other.client.from("feature_wish_votes").insert({ wish_id: wish, user_id: other.id })).error).not.toBeNull();
  });
  it("höchstens 5 neue Wünsche pro Tag", async () => {
    for (let i = 0; i < 4; i++) await other.client.from("feature_wishes").insert({ id: randomUUID(), user_id: other.id, audience: "user", title: `Wunsch Nummer ${i}` });
    expect((await other.client.from("feature_wishes").insert({ id: randomUUID(), user_id: other.id, audience: "user", title: "Wunsch Nummer 5" })).error).toBeNull();
    expect((await other.client.from("feature_wishes").insert({ id: randomUUID(), user_id: other.id, audience: "user", title: "Wunsch Nummer 6" })).error?.message).toContain("wish_limit");
  });
});

describe("Rückgewinnung und Partner", () => {
  let code: string;
  beforeAll(async () => {
    code = randomUUID();
    await admin().from("promo_codes").insert({ id: code, code: `AG${randomUUID().slice(0, 6).toUpperCase()}`, audience: "coach", campaign: "test", duration: "once", livemode: false,
      percent_off: 10, stripe_coupon_id: `co_${randomUUID().slice(0, 8)}`, stripe_promotion_code_id: `promo_${randomUUID().slice(0, 8)}` });
  });
  afterAll(async () => { await admin().from("promo_codes").delete().eq("id", code); });
  it("Admin-RPCs sind für Coaches gesperrt", async () => {
    for (const r of await Promise.all([
      owner.client.rpc("admin_winback_list", { p_days: 180 }),
      owner.client.rpc("admin_queue_winback", { p_org: org, p_bodies: { de: "x" } }),
      owner.client.rpc("admin_partner_overview"),
      owner.client.rpc("admin_set_code_partner", { p_code: code, p_email: owner.email, p_pct: 50 }),
      owner.client.rpc("admin_record_partner_payout", { p_partner: owner.id, p_month: "2026-01" }),
    ])) expect(r.error?.code).toBe("42501");
    expect((await superAdmin.client.rpc("admin_winback_list", { p_days: 180 })).error).toBeNull();
  });
  it("Rückgewinnung nur für gekündigte Konten", async () => {
    expect((await superAdmin.client.rpc("admin_queue_winback", { p_org: org, p_bodies: { de: "Hallo" } })).error?.code).toBe("P0002");
  });
  it("Partner sieht nur eigene Zahlen nach Zuordnung", async () => {
    expect((await owner.client.rpc("is_affiliate")).data).toBe(false);
    expect((await owner.client.rpc("affiliate_overview")).data).toBeNull();
    expect((await superAdmin.client.rpc("admin_set_code_partner", { p_code: code, p_email: "niemand@test.coachwerk.invalid", p_pct: 10 })).error?.code).toBe("P0002");
    expect((await superAdmin.client.rpc("admin_set_code_partner", { p_code: code, p_email: owner.email, p_pct: 60 })).error?.code).toBe("22023");
    expect((await superAdmin.client.rpc("admin_set_code_partner", { p_code: code, p_email: owner.email, p_pct: 15 })).error).toBeNull();
    expect((await owner.client.rpc("is_affiliate")).data).toBe(true);
    const ov = (await owner.client.rpc("affiliate_overview")).data as { codes: { commissionPct: number }[] };
    expect(ov.codes).toHaveLength(1);
    expect(Number(ov.codes[0].commissionPct)).toBe(15);
    expect((await other.client.rpc("affiliate_overview")).data).toBeNull();
    expect((await owner.client.from("partner_payouts").insert({ partner_user_id: owner.id, month: "2026-01", amount_cents: 1 })).error).not.toBeNull();
    expect((await superAdmin.client.rpc("admin_record_partner_payout", { p_partner: owner.id, p_month: "2026-01" })).error?.code).toBe("P0002");
  });
});

describe("A/B-Tests", () => {
  const key = `ag_${randomUUID().slice(0, 6).replace(/-/g, "")}`;
  afterAll(async () => { await admin().from("ab_experiments").delete().eq("key", key); });
  it("nur Super-Admins verwalten Tests; anonym nur aktiver Test und Zählen", async () => {
    expect((await owner.client.from("ab_experiments").insert({ key: `${key}x`, name: "x", variant_b: {} })).error).not.toBeNull();
    await admin().from("ab_experiments").update({ active: false }).eq("active", true);
    expect((await superAdmin.client.from("ab_experiments").insert({ key, name: "Hero", variant_b: { de: { title: "Neu" } }, active: true })).error).toBeNull();
    const active = (await anon().rpc("active_ab_experiment")).data as { key: string };
    expect(active.key).toBe(key);
    expect((await anon().rpc("ab_track", { p_key: key, p_variant: "b", p_event: "view" })).error).toBeNull();
    expect((await anon().rpc("ab_track", { p_key: key, p_variant: "b", p_event: "click" })).error).toBeNull();
    expect((await anon().rpc("ab_track", { p_key: "gibtsnicht", p_variant: "a", p_event: "view" })).error).toBeNull();
    const stats = (await superAdmin.client.from("ab_stats").select("views, clicks").eq("experiment_key", key)).data;
    expect(stats).toEqual([{ views: 1, clicks: 1 }]);
    expect((await anon().from("ab_stats").select("views")).error).not.toBeNull();
    expect((await owner.client.from("ab_stats").select("views")).data).toEqual([]);
    expect((await superAdmin.client.from("ab_experiments").insert({ key: `${key}2`, name: "Zweiter", variant_b: {}, active: true })).error).not.toBeNull();
  });
});
