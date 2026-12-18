import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Admin-Betrieb: Systemwächter, Status-Verlauf, Datenschutz-Fristen, Steuer-Export, Coach-Gesundheit, Funktions-Pfade, Tarif-Ansicht. */
let owner: TestUser, superAdmin: TestUser, noMfa: TestUser;
let org: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

beforeAll(async () => {
  [owner, superAdmin, noMfa] = await Promise.all([createUser("ao-owner"), createSuperAdmin("ao-admin"), createSuperAdmin("ao-nomfa", { mfa: false })]);
  org = (await owner.client.rpc("create_organization", { p_name: "Betrieb A", p_slug: slug("ao-a") })).data as string;
});

describe("Admin-RPCs", () => {
  const calls = (c: TestUser["client"]) => [
    c.rpc("admin_coach_health"), c.rpc("admin_feature_paths", { p_days: 365 }), c.rpc("admin_tax_export", { p_period: "2026-12" }),
    c.rpc("admin_org_view", { p_org: org }), c.rpc("system_watch_metrics"),
  ];
  it("Coach und Super-Admin ohne 2FA bekommen nichts", async () => {
    for (const r of await Promise.all([...calls(owner.client), ...calls(noMfa.client)])) expect(r.error?.code).toBe("42501");
  });
  it("Super-Admin mit 2FA bekommt Daten; ungültiger Zeitraum wird abgelehnt", async () => {
    for (const r of await Promise.all(calls(superAdmin.client))) expect(r.error).toBeNull();
    const view = (await superAdmin.client.rpc("admin_org_view", { p_org: org })).data as { name: string; features: string[] };
    expect(view.name).toBe("Betrieb A");
    expect((await superAdmin.client.rpc("admin_tax_export", { p_period: "12-2026" })).error?.code).toBe("22023");
  });
});

describe("Systemwächter und Status-Verlauf", () => {
  let id: string;
  beforeAll(async () => {
    id = randomUUID();
    const at = new Date().toISOString();
    await admin().from("system_incidents").insert({ id, check_key: "database", severity: "down", is_public: true, resolved_at: at });
    await admin().from("system_incidents").insert({ check_key: "emails", severity: "degraded", is_public: false, detail: { failed: 7 }, resolved_at: at });
  });
  it("nur Super-Admins lesen Störungen; Schreiben ist für alle Nutzer gesperrt", async () => {
    expect((await owner.client.from("system_incidents").select("id")).data).toEqual([]);
    expect(((await superAdmin.client.from("system_incidents").select("id").eq("id", id)).data ?? []).length).toBe(1);
    expect((await superAdmin.client.from("system_incidents").insert({ check_key: "auth", severity: "down" })).error).not.toBeNull();
  });
  it("öffentlicher Verlauf zeigt nur öffentliche Störungen ohne Details", async () => {
    const { data, error } = await anon().rpc("public_status_history", { p_days: 90 });
    expect(error).toBeNull();
    const list = data as { component: string; detail?: unknown }[];
    expect(list.some((i) => i.component === "database")).toBe(true);
    expect(list.some((i) => i.component === "emails")).toBe(false);
    expect(list.every((i) => i.detail === undefined)).toBe(true);
  });
  it("offene Störung je Bereich höchstens einmal", async () => {
    expect((await admin().from("system_incidents").insert({ check_key: "jobs", severity: "degraded" })).error).toBeNull();
    expect((await admin().from("system_incidents").insert({ check_key: "jobs", severity: "down" })).error).not.toBeNull();
    await admin().from("system_incidents").update({ resolved_at: new Date().toISOString() }).eq("check_key", "jobs").is("resolved_at", null);
  });
});

describe("Datenschutz-Fristen", () => {
  it("nur der Systemjob holt fällige Erinnerungen, je Stufe genau einmal, an den Inhaber", async () => {
    const rid = randomUUID();
    const created = new Date(Date.now() - 29 * 86400000).toISOString();
    await admin().from("privacy_requests").insert({ id: rid, user_id: owner.id, organization_id: org, kind: "access", created_at: created });
    expect((await owner.client.rpc("claim_privacy_deadline_notices")).error).not.toBeNull();
    expect((await anon().rpc("claim_privacy_deadline_notices")).error).not.toBeNull();
    const first = (await admin().rpc("claim_privacy_deadline_notices")).data as { requestId: string; stage: string; recipients: string[] }[];
    const mine = first.filter((d) => d.requestId === rid);
    expect(mine).toHaveLength(1);
    expect(mine[0].stage).toBe("2d");
    expect(mine[0].recipients).toEqual([owner.id]);
    const second = (await admin().rpc("claim_privacy_deadline_notices")).data as { requestId: string }[];
    expect(second.some((d) => d.requestId === rid)).toBe(false);
    expect((await owner.client.from("privacy_deadline_notices").select("request_id")).data ?? []).toEqual([]);
  });
});
