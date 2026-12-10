import { beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";
import { verifyWebhook } from "@/lib/api/keys";

vi.mock("server-only", () => ({}));
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

/** Paket 6b: API-Schlüssel, Rate-Limit, Webhooks (Ereignisse ohne Gesundheitsdaten, Testmodus). */
let owner: TestUser, coach: TestUser, outsider: TestUser;
let org: string, otherOrg: string;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const rnd = (n: number) => randomUUID().replace(/-/g, "").slice(0, n);

async function key(o: string, opts: { mode?: "live" | "test"; rate?: number; scopes?: string[] } = {}) {
  const prefix = `vyr_${opts.mode ?? "live"}_${rnd(8)}`;
  const full = `${prefix}_${rnd(32)}${rnd(8)}`;
  const id = randomUUID();
  const { error } = await admin().from("api_keys").insert({ id, organization_id: o, name: "K", prefix, key_hash: hash(full), mode: opts.mode ?? "live", scopes: opts.scopes ?? ["clients:read"], rate_limit_per_min: opts.rate ?? 120 });
  if (error) throw error;
  return { id, full };
}

beforeAll(async () => {
  [owner, coach, outsider] = await Promise.all(["p6b-owner", "p6b-coach", "p6b-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P6b", p_slug: slug("p6b") })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "P6b X", p_slug: slug("p6bx") })).data as string;
  await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" });
});

describe("API-Schlüssel", () => {
  it("nur mit Tarif-Funktion und organization.manage; Hash nie lesbar", async () => {
    const row = () => ({ organization_id: org, name: "Zapier", prefix: `vyr_test_${rnd(8)}`, key_hash: hash(randomUUID()), mode: "test", scopes: ["clients:read"] });
    expect((await owner.client.from("api_keys").insert(row())).error).not.toBeNull();
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["integrations"] });
    expect((await coach.client.from("api_keys").insert(row())).error).not.toBeNull();
    expect((await owner.client.from("api_keys").insert({ ...row(), scopes: ["checkins:read"] })).error).not.toBeNull();
    const r = row();
    expect((await owner.client.from("api_keys").insert(r)).error).toBeNull();
    expect((await owner.client.from("api_keys").select("key_hash")).error).not.toBeNull();
    const { data } = await owner.client.from("api_keys").select("id, prefix, created_by").eq("prefix", r.prefix).single();
    expect(data!.created_by).toBe(owner.id);
    expect((await coach.client.from("api_keys").select("id")).data).toEqual([]);
    expect((await outsider.client.from("api_keys").select("id")).data).toEqual([]);
    expect((await owner.client.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", data!.id)).error).toBeNull();
    expect((await owner.client.from("api_keys").update({ revoked_at: null }).eq("id", data!.id)).error).not.toBeNull();
  });

  it("Authentifizierung mit Rate-Limit, Widerruf und Tarifprüfung", async () => {
    const k = await key(org, { rate: 10 });
    const auth = async (h: string) => (await admin().rpc("api_authenticate", { p_hash: h })).data![0];
    expect(await auth(hash("falsch"))).toMatchObject({ allowed: false, reason: "invalid" });
    const first = await auth(hash(k.full));
    expect(first).toMatchObject({ allowed: true, organization_id: org, mode: "live", scopes: ["clients:read"] });
    for (let i = 0; i < 9; i++) await auth(hash(k.full));
    const over = await auth(hash(k.full));
    if (first.hits === 1) expect(over).toMatchObject({ allowed: false, reason: "rate_limited" });
    const other = await key(otherOrg);
    expect(await auth(hash(other.full))).toMatchObject({ allowed: false, reason: "plan" });
    await admin().from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", k.id);
    expect(await auth(hash(k.full))).toMatchObject({ allowed: false, reason: "invalid" });
    expect((await owner.client.rpc("api_authenticate", { p_hash: hash(k.full) })).error).not.toBeNull();
  });
});

describe("Webhooks", () => {
  let live: string, test: string;
  it("nur HTTPS, Ereignisse aus der Liste", async () => {
    const base = { organization_id: org, events: ["client.created"], secret: `whsec_${rnd(32)}` };
    expect((await owner.client.from("webhook_endpoints").insert({ ...base, url: "http://example.org/hook" })).error).not.toBeNull();
    expect((await owner.client.from("webhook_endpoints").insert({ ...base, url: "https://example.org/hook", events: ["checkin.submitted"] })).error).not.toBeNull();
    expect((await coach.client.from("webhook_endpoints").insert({ ...base, url: "https://example.org/hook" })).error).not.toBeNull();
    live = randomUUID(); test = randomUUID();
    expect((await owner.client.from("webhook_endpoints").insert({ ...base, id: live, url: "https://example.org/live", events: ["client.created", "client.updated", "lead.created"] })).error).toBeNull();
    expect((await owner.client.from("webhook_endpoints").insert({ ...base, id: test, url: "https://example.org/test", mode: "test", events: ["client.created"] })).error).toBeNull();
    expect((await owner.client.from("webhook_endpoints").update({ secret: `whsec_${rnd(32)}` }).eq("id", live)).error).not.toBeNull();
  });

  it("Ereignisse: Live nur echte Kunden, Test nur Demo-Kunden, ohne Gesundheitsdaten", async () => {
    const real = randomUUID(); const demo = randomUUID();
    await admin().from("clients").insert([
      { id: real, organization_id: org, first_name: "Echt", status: "prospect", goals: "Gesundheitsziel", is_demo: false },
      { id: demo, organization_id: org, first_name: "Demo", status: "prospect", goals: "x", is_demo: true },
    ]);
    const liveRows = (await admin().from("webhook_deliveries").select("event_type, payload").eq("endpoint_id", live)).data!;
    expect(liveRows.map((r) => r.event_type)).toEqual(["client.created"]);
    const p = liveRows[0].payload as { data: Record<string, unknown>; livemode: boolean };
    expect(p.livemode).toBe(true);
    expect(p.data.id).toBe(real);
    expect(p.data).not.toHaveProperty("goals");
    expect(p.data).not.toHaveProperty("custom_fields");
    const testRows = (await admin().from("webhook_deliveries").select("payload").eq("endpoint_id", test)).data!;
    expect(testRows.map((r) => (r.payload as { data: { id: string } }).data.id)).toEqual([demo]);
    // Änderungen an Gesundheits-/Freitextfeldern lösen kein Ereignis aus
    await admin().from("clients").update({ goals: "neu" }).eq("id", real);
    await admin().from("clients").update({ status: "active" }).eq("id", real);
    expect((await admin().from("webhook_deliveries").select("event_type").eq("endpoint_id", live).eq("event_type", "client.updated")).data).toHaveLength(1);
    await admin().from("leads").insert({ organization_id: org, first_name: "Lea", email: "lea@example.org", answers: { q: "Rückenschmerzen" }, privacy_consent_at: new Date().toISOString() });
    const lead = (await admin().from("webhook_deliveries").select("payload").eq("endpoint_id", live).eq("event_type", "lead.created").single()).data!;
    expect(JSON.stringify(lead.payload)).not.toContain("Rückenschmerzen");
    expect((await owner.client.from("webhook_deliveries").select("id").eq("endpoint_id", live)).data!.length).toBeGreaterThan(0);
    expect((await coach.client.from("webhook_deliveries").select("id")).data).toEqual([]);
  });

  it("Zustellung: Reservieren, Backoff, Pausieren nach Fehlerserie; Testereignis nur für Verwalter", async () => {
    expect((await coach.client.rpc("send_webhook_test", { p_endpoint: live })).error).not.toBeNull();
    const ping = (await owner.client.rpc("send_webhook_test", { p_endpoint: live })).data as string;
    expect(ping).toBeTruthy();
    expect((await owner.client.rpc("claim_webhook_deliveries", { p_limit: 10 })).error).not.toBeNull();
    const claimed = (await admin().rpc("claim_webhook_deliveries", { p_limit: 200 })).data!;
    const mine = claimed.find((c: { id: string }) => c.id === ping)!;
    expect(mine).toMatchObject({ url: "https://example.org/live", event_type: "ping", attempts: 1 });
    await admin().rpc("finish_webhook_delivery", { p_id: ping, p_ok: false, p_status: 500, p_error: "http_500" });
    const d = (await admin().from("webhook_deliveries").select("status, next_attempt_at, last_error").eq("id", ping).single()).data!;
    expect(d.status).toBe("pending");
    expect(new Date(d.next_attempt_at).getTime()).toBeGreaterThan(Date.now() + 30_000);
    await admin().from("webhook_endpoints").update({ consecutive_failures: 24 }).eq("id", live);
    await admin().from("webhook_deliveries").update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() }).eq("id", ping);
    await admin().rpc("claim_webhook_deliveries", { p_limit: 200 });
    await admin().rpc("finish_webhook_delivery", { p_id: ping, p_ok: false, p_status: 0, p_error: "timeout" });
    const ep = (await admin().from("webhook_endpoints").select("enabled, disabled_reason").eq("id", live).single()).data!;
    expect(ep).toEqual({ enabled: false, disabled_reason: "failures" });
    // Verwalter kann den Fehlerzähler nicht manipulieren; Reaktivieren setzt ihn zurück
    expect((await owner.client.from("webhook_endpoints").update({ enabled: true }).eq("id", live)).error).toBeNull();
    expect((await admin().from("webhook_endpoints").select("enabled, consecutive_failures, disabled_reason").eq("id", live).single()).data).toEqual({ enabled: true, consecutive_failures: 0, disabled_reason: null });
  });
});

describe("Zustellung durch den Systemjob", () => {
  it("signiert, sendet an öffentliche Ziele und sperrt private Adressen", async () => {
    const { deliverWebhooks } = await import("@/server/webhooks");
    const ok = randomUUID(); const priv = randomUUID();
    const secret = `whsec_${rnd(32)}`;
    await admin().from("webhook_endpoints").insert([
      { id: ok, organization_id: org, url: "https://public.example.org/in", events: ["task.created"], secret },
      { id: priv, organization_id: org, url: "https://intern.example.org/in", events: ["task.created"], secret },
    ]);
    // Nur diese beiden Ziele sollen zugestellt werden
    await admin().from("webhook_deliveries").update({ next_attempt_at: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org).eq("status", "pending");
    await admin().from("tasks").insert({ organization_id: org, audience: "team", title: "Synthetische Aufgabe" });
    const calls: { url: string; headers: Record<string, string>; body: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    const lookup = async (h: string) => [{ address: h.startsWith("intern") ? "10.0.0.8" : "93.184.215.14" }];
    const r = await deliverWebhooks(50, { fetchImpl, lookup });
    expect(r).toEqual({ sent: 1, failed: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://public.example.org/in");
    expect(calls[0].headers["X-Vyron-Event"]).toBe("task.created");
    expect(verifyWebhook(secret, calls[0].body, calls[0].headers["X-Vyron-Signature"])).toBe(true);
    const blocked = (await admin().from("webhook_deliveries").select("status, last_error").eq("endpoint_id", priv).single()).data;
    expect(blocked).toEqual({ status: "pending", last_error: "target_private" });
    expect((await admin().from("webhook_deliveries").select("status").eq("endpoint_id", ok).single()).data!.status).toBe("success");
  });
});
