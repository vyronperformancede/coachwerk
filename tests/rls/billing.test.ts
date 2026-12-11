import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Tarife, Testphase, Limits und Abo-Daten. */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, clientUser: TestUser, superAdmin: TestUser, superNoMfa: TestUser, newStaff: TestUser;
let orgA: string, orgB: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

beforeAll(async () => {
  [ownerA, ownerB, coachA, clientUser, newStaff] = await Promise.all(["b-ownerA", "b-ownerB", "b-coachA", "b-client", "b-staff"].map(createUser));
  superAdmin = await createSuperAdmin("b-super");
  superNoMfa = await createSuperAdmin("b-super-nomfa", { mfa: false });
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Abo A", p_slug: slug("abo-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Abo B", p_slug: slug("abo-b") })).data as string;
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: coachA.id, role: "coach" },
    { organization_id: orgA, user_id: clientUser.id, role: "client" },
  ]);
});

describe("Tarife", () => {
  it("öffentlich lesbar, freigegebene Standardpreise ohne Stripe-Zuordnung, nur Super-Admin ändert", async () => {
    const plans = await anon().from("subscription_plans").select("key, max_active_clients").eq("audience", "coach").order("sort");
    expect(plans.data?.map((p) => p.key)).toEqual(["starter", "professional", "business", "enterprise"]);
    expect(plans.data?.[0].max_active_clients).toBe(5);
    const prices = await anon().from("plan_prices").select("amount_cents, stripe_price_id, subscription_plans!inner(audience)").eq("subscription_plans.audience", "coach");
    expect(prices.data!.length).toBe(6);
    // Beträge aus der Migration 20261211001800; Stripe-IDs ordnet erst `pnpm billing:stripe-sync` zu
    expect(prices.data!.map((p) => p.amount_cents).sort((x, y) => x! - y!)).toEqual([1999, 4999, 12999, 19990, 49990, 129990]);
    expect(prices.data!.every((p) => p.stripe_price_id === null)).toBe(true);
    expect((await ownerA.client.from("subscription_plans").update({ max_active_clients: 999 }).eq("key", "starter").select("id")).data ?? []).toEqual([]);
    // Ohne Zwei-Faktor-Anmeldung keine Admin-Rechte (auch nicht direkt über die API)
    expect((await superNoMfa.client.from("subscription_plans").update({ description: "Ohne MFA" }).eq("key", "starter").select("id")).data ?? []).toEqual([]);
    expect((await superAdmin.client.from("subscription_plans").update({ description: "Geprüft" }).eq("key", "starter").select("id")).data).toHaveLength(1);
  });

  it("Preisänderungen nur durch Super-Admin und protokolliert", async () => {
    const { data: plan } = await anon().from("subscription_plans").select("id").eq("key", "starter").single();
    expect((await ownerA.client.from("plan_prices").update({ amount_cents: 100 }).eq("plan_id", plan!.id).select("id")).data ?? []).toEqual([]);
    const upd = await superAdmin.client.from("plan_prices").update({ stripe_price_id: "price_TestAudit1", amount_cents: 1234 }).eq("plan_id", plan!.id).eq("interval", "month").select("id");
    expect(upd.data).toHaveLength(1);
    const log = await admin().from("audit_logs").select("actor_id, action, metadata").eq("entity_id", upd.data![0].id).order("id", { ascending: false }).limit(1).single();
    expect(log.data).toMatchObject({ actor_id: superAdmin.id, action: "plan_prices.update", metadata: { amount_cents: 1234 } });
    // zurücksetzen auf den freigegebenen Standardpreis
    await admin().from("plan_prices").update({ stripe_price_id: null, amount_cents: 1999 }).eq("plan_id", plan!.id).eq("interval", "month");
  });
});

describe("Testphase und Berechtigungen", () => {
  it("neue Organisation startet in der Testphase, Abo nur für Abrechnungsrecht sichtbar", async () => {
    const e = await ownerA.client.rpc("my_entitlements", { p_org: orgA });
    expect(e.error).toBeNull();
    expect(e.data).toMatchObject({ active: true, status: "trialing", plan: "business", maxActiveClients: 100 });
    expect(e.data.features).toContain("nutrition");
    expect((await coachA.client.rpc("my_entitlements", { p_org: orgA })).error).toBeNull();
    expect((await clientUser.client.rpc("my_entitlements", { p_org: orgA })).error).not.toBeNull();
    expect((await ownerB.client.rpc("my_entitlements", { p_org: orgA })).error).not.toBeNull();
    expect((await ownerA.client.from("subscriptions").select("status").eq("organization_id", orgA)).data).toHaveLength(1);
    expect((await coachA.client.from("subscriptions").select("status").eq("organization_id", orgA)).data).toEqual([]);
    expect((await ownerB.client.from("subscriptions").select("status").eq("organization_id", orgA)).data).toEqual([]);
  });

  it("Abo-Daten sind für Nutzer nicht schreibbar", async () => {
    expect((await ownerA.client.from("subscriptions").update({ status: "active" }).eq("organization_id", orgA).select("id")).data ?? []).toEqual([]);
    expect((await ownerA.client.from("subscriptions").insert({ organization_id: orgB, plan_id: randomUUID(), status: "active" })).error).not.toBeNull();
    expect((await ownerA.client.from("stripe_events").select("id")).data ?? []).toEqual([]);
    expect((await ownerA.client.from("organization_entitlement_overrides").insert({ organization_id: orgA, max_active_clients: 1000 })).error).not.toBeNull();
  });
});

describe("Limits", () => {
  it("Kundenlimit greift für das Team, nicht für Systemprozesse", async () => {
    await superAdmin.client.from("organization_entitlement_overrides").insert({ organization_id: orgA, max_active_clients: 1 });
    expect((await ownerA.client.from("clients").insert({ organization_id: orgA, first_name: "Eins", status: "active" })).error).toBeNull();
    const second = await ownerA.client.from("clients").insert({ organization_id: orgA, first_name: "Zwei", status: "active" });
    expect(second.error?.message).toContain("plan_limit_clients");
    // Archivierte/pausierte zählen nicht
    expect((await ownerA.client.from("clients").insert({ organization_id: orgA, first_name: "Pausiert", status: "paused" })).error).toBeNull();
    expect((await admin().from("clients").insert({ organization_id: orgA, first_name: "System", status: "active" })).error).toBeNull();
    await admin().from("organization_entitlement_overrides").delete().eq("organization_id", orgA);
  });

  it("Teamlimit greift beim Hinzufügen von Mitarbeitenden", async () => {
    await admin().from("organization_entitlement_overrides").insert({ organization_id: orgA, max_staff: 2 });
    const res = await ownerA.client.from("organization_members").insert({ organization_id: orgA, user_id: newStaff.id, role: "staff" });
    expect(res.error?.message).toContain("plan_limit_staff");
    await admin().from("organization_entitlement_overrides").delete().eq("organization_id", orgA);
  });

  it("Speicherlimit greift bei neuen Dateien", async () => {
    await admin().from("organization_entitlement_overrides").insert({ organization_id: orgA, storage_mb: 0 });
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: "Datei", status: "active" });
    const id = randomUUID();
    const res = await ownerA.client.from("files").insert({ id, organization_id: orgA, client_id: cid, uploaded_by: ownerA.id, purpose: "checkin", path: `${orgA}/${cid}/checkin/${id}.png`, mime_type: "image/png", size_bytes: 100 });
    expect(res.error?.message).toContain("plan_limit_storage");
    await admin().from("organization_entitlement_overrides").delete().eq("organization_id", orgA);
  });

  it("abgelaufene Testphase sperrt neue Kunden, Daten bleiben lesbar", async () => {
    await admin().from("subscriptions").update({ trial_end: new Date(Date.now() - 86400_000).toISOString() }).eq("organization_id", orgB);
    const e = await ownerB.client.rpc("my_entitlements", { p_org: orgB });
    expect(e.data).toMatchObject({ active: false, status: "expired", maxActiveClients: 0, features: [] });
    expect((await ownerB.client.from("clients").insert({ organization_id: orgB, first_name: "Neu", status: "invited" })).error?.message).toContain("plan_limit_clients");
    expect((await ownerB.client.from("clients").select("id").eq("organization_id", orgB)).error).toBeNull();
  });

  it("Zahlungsverzug: Kulanzzeit, danach gesperrt", async () => {
    await admin().from("subscriptions").update({ status: "past_due", current_period_end: new Date(Date.now() - 2 * 86400_000).toISOString() }).eq("organization_id", orgB);
    expect((await ownerB.client.rpc("my_entitlements", { p_org: orgB })).data.active).toBe(true);
    await admin().from("subscriptions").update({ current_period_end: new Date(Date.now() - 10 * 86400_000).toISOString() }).eq("organization_id", orgB);
    expect((await ownerB.client.rpc("my_entitlements", { p_org: orgB })).data.active).toBe(false);
  });
});
