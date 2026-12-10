import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Super-Admin: nur mit 2FA, nur Kennzahlen/Verwaltung, kein Zugriff auf Kundeninhalte, alles auditiert. */
let sa: TestUser, saNoMfa: TestUser, owner: TestUser, member: TestUser;
let org: string;

beforeAll(async () => {
  [owner, member] = await Promise.all(["ad-owner", "ad-member"].map(createUser));
  sa = await createSuperAdmin("ad-super");
  saNoMfa = await createSuperAdmin("ad-super-nomfa", { mfa: false });
  org = (await owner.client.rpc("create_organization", { p_name: "Admin Test Org", p_slug: slug("adm") })).data as string;
  await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: "Geheim", last_name: "Kunde", status: "active" });
});

describe("Super-Admin", () => {
  it("Kennzahlen nur mit 2FA und ohne Kundeninhalte", async () => {
    for (const u of [saNoMfa, owner, member]) expect((await u.client.rpc("admin_platform_stats")).error).not.toBeNull();
    const { data, error } = await sa.client.rpc("admin_platform_stats");
    expect(error).toBeNull();
    const s = data as { organizations: { total: number }; activeClients: number; subscriptions: { trialing: number } };
    expect(s.organizations.total).toBeGreaterThanOrEqual(1);
    expect(s.activeClients).toBeGreaterThanOrEqual(1);
    expect(s.subscriptions.trialing).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(data)).not.toContain("Geheim");
    // weiterhin kein direkter Zugriff auf Kundendaten
    expect((await sa.client.from("clients").select("id").eq("organization_id", org)).data).toEqual([]);
  });

  it("Organisationen auflisten, sperren und entsperren (auditiert)", async () => {
    const list = (await sa.client.rpc("admin_list_organizations", { p_query: "Admin Test Org" })).data as { id: string; owner: { email: string }; activeClients: number }[];
    const row = list.find((o) => o.id === org)!;
    expect(row.owner.email).toBe(owner.email);
    expect(row.activeClients).toBe(1);
    expect(JSON.stringify(list)).not.toContain("Geheim");
    expect((await owner.client.rpc("admin_set_organization_status", { p_org: org, p_status: "suspended", p_reason: "Test Sperre" })).error).not.toBeNull();
    expect((await sa.client.rpc("admin_set_organization_status", { p_org: org, p_status: "suspended", p_reason: "x" })).error).not.toBeNull();
    expect((await sa.client.rpc("admin_set_organization_status", { p_org: org, p_status: "suspended", p_reason: "Zahlungsbetrug (Test)" })).error).toBeNull();
    // Gesperrte Organisation: Team verliert Zugriff
    expect((await owner.client.from("organizations").select("id").eq("id", org)).data).toEqual([]);
    expect((await sa.client.rpc("admin_set_organization_status", { p_org: org, p_status: "active", p_reason: "Klärung erfolgt" })).error).toBeNull();
    expect((await owner.client.from("organizations").select("id").eq("id", org)).data).toHaveLength(1);
    const log = await admin().from("audit_logs").select("action, actor_id").eq("entity_id", org).eq("action", "organization.suspended").single();
    expect(log.data!.actor_id).toBe(sa.id);
  });

  it("Benutzer sperren nur mit Begründung, nicht sich selbst", async () => {
    const users = (await sa.client.rpc("admin_list_users", { p_query: member.email })).data as { id: string }[];
    expect(users.map((u) => u.id)).toEqual([member.id]);
    expect((await owner.client.rpc("admin_set_user_lock", { p_user: member.id, p_locked: true, p_reason: "Missbrauch" })).error).not.toBeNull();
    expect((await sa.client.rpc("admin_set_user_lock", { p_user: sa.id, p_locked: true, p_reason: "Selbstsperre" })).error).not.toBeNull();
    expect((await sa.client.rpc("admin_set_user_lock", { p_user: member.id, p_locked: true, p_reason: "Missbrauch (Test)" })).error).toBeNull();
    expect((await member.client.rpc("my_account_locked")).data).toBe(true);
    // Nutzer kann die Sperre nicht selbst aufheben
    await member.client.from("profiles").update({ account_locked_at: null }).eq("id", member.id);
    expect((await member.client.rpc("my_account_locked")).data).toBe(true);
    expect((await sa.client.rpc("admin_set_user_lock", { p_user: member.id, p_locked: false, p_reason: "Entsperrt (Test)" })).error).toBeNull();
    expect((await member.client.rpc("my_account_locked")).data).toBe(false);
  });

  it("Wartungsmodus und Ankündigung: Admin schreibt (validiert, auditiert), alle lesen", async () => {
    expect((await owner.client.from("system_settings").update({ value: { enabled: true, message: "x" } }).eq("key", "system.maintenance").select("key")).data ?? []).toEqual([]);
    expect((await sa.client.from("system_settings").update({ value: { enabled: true, message: 1 } }).eq("key", "system.announcement")).error).not.toBeNull();
    expect((await sa.client.from("system_settings").update({ value: { enabled: true, message: "Neue Funktionen verfügbar", tone: "info" } }).eq("key", "system.announcement")).error).toBeNull();
    const notice = (await member.client.rpc("system_notice")).data as { announcement: { enabled: boolean; message: string } };
    expect(notice.announcement).toMatchObject({ enabled: true, message: "Neue Funktionen verfügbar" });
    await sa.client.from("system_settings").update({ value: { enabled: false, message: "", tone: "info" } }).eq("key", "system.announcement");
    const log = await admin().from("audit_logs").select("actor_id").eq("action", "system_settings.update").eq("entity_id", "system.announcement").order("created_at", { ascending: false }).limit(1).single();
    expect(log.data!.actor_id).toBe(sa.id);
  });

  it("Fehlerprotokoll und Systemstatus nur für Admins", async () => {
    await admin().from("error_events").insert({ route: "/app/kunden/[id]", kind: "Error", digest: "123", method: "GET", context: "render" });
    expect((await owner.client.from("error_events").select("id")).data).toEqual([]);
    expect(((await sa.client.from("error_events").select("route")).data ?? []).length).toBeGreaterThan(0);
    expect((await owner.client.from("error_events").insert({ route: "/x", kind: "Error" })).error).not.toBeNull();
    expect((await owner.client.rpc("admin_system_status")).error).not.toBeNull();
    expect((await sa.client.rpc("admin_system_status")).error).toBeNull();
  });

  it("Individuelle Limits je Organisation nur durch Admin (auditiert)", async () => {
    expect((await owner.client.from("organization_entitlement_overrides").upsert({ organization_id: org, max_active_clients: 999 })).error).not.toBeNull();
    expect((await sa.client.from("organization_entitlement_overrides").upsert({ organization_id: org, max_active_clients: 300, extra_features: ["integrations"], note: "Enterprise-Test" })).error).toBeNull();
    const ent = (await owner.client.rpc("my_entitlements", { p_org: org })).data as { maxActiveClients: number; features: string[] };
    expect(ent.maxActiveClients).toBe(300);
    expect(ent.features).toContain("integrations");
    const log = await admin().from("audit_logs").select("organization_id").eq("action", "organization_entitlement_overrides.insert").eq("entity_id", org).single();
    expect(log.data!.organization_id).toBe(org);
  });
});
