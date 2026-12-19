import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Erholungsampel: nur nach Einwilligung, nur der Kunde selbst; Coach nur mit Freigabe; Kurzbefehl nur über Hash-Schlüssel. */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser, c2: TestUser;
let org: string, cl1: string, cl2: string, coachMember: string;
const flag = async (on: boolean) => { await admin().from("feature_flags").update({ enabled: on }).eq("key", "module.recovery"); };
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  [owner, coach, other, c1, c2] = await Promise.all(["rc-owner", "rc-coach", "rc-other", "rc-c1", "rc-c2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "RC", p_slug: slug("rc") })).data as string;
  [cl1, cl2] = [randomUUID(), randomUUID()];
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([c1, c2].map((c) => ({ organization_id: org, user_id: c.id, role: "client" })));
  coachMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!.id;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: cl1, member_id: coachMember, is_primary: true });
  await flag(true);
});
afterAll(async () => { await flag(true); });

describe("Erholungsampel", () => {
  it("Werte erst nach eigener Einwilligung; andere Kunden und Coaches sehen nichts", async () => {
    const row = { organization_id: org, client_id: cl1, log_date: today(), sleep_minutes: 430, resting_hr: 52, hrv_ms: 61 };
    expect((await c1.client.from("recovery_logs").insert(row)).error?.message).toContain("recovery_not_enabled");
    // Niemand kann die Einwilligung für einen anderen Kunden erteilen
    expect((await c2.client.from("recovery_settings").insert({ client_id: cl1, organization_id: org })).error).not.toBeNull();
    expect((await coach.client.from("recovery_settings").insert({ client_id: cl1, organization_id: org })).error).not.toBeNull();
    expect((await c1.client.from("recovery_settings").insert({ client_id: cl1, organization_id: org })).error).toBeNull();
    expect((await c1.client.from("recovery_logs").insert(row)).error).toBeNull();
    // Einwilligungszeitpunkt ist geschützt
    await c1.client.from("recovery_settings").update({ consent_at: "2020-01-01T00:00:00Z" }).eq("client_id", cl1);
    expect((await admin().from("recovery_settings").select("consent_at").eq("client_id", cl1).single()).data!.consent_at).not.toContain("2020-01-01");
    expect((await c2.client.from("recovery_logs").select("log_date")).data).toEqual([]);
    expect((await coach.client.from("recovery_logs").select("log_date")).data).toEqual([]);
    expect((await coach.client.from("recovery_settings").select("client_id")).data).toEqual([]);
    expect((await coach.client.from("recovery_logs").insert({ ...row, log_date: "2026-12-01" })).error).not.toBeNull();
  });

  it("Coach liest nur mit Freigabe, ändert nie; Widerruf und Schalter wirken sofort", async () => {
    const share = await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "recovery" }).select("id").single();
    expect(share.error).toBeNull();
    expect((await coach.client.from("recovery_logs").select("hrv_ms")).data).toEqual([{ hrv_ms: 61 }]);
    expect((await coach.client.from("recovery_settings").select("adapt_training")).data).toEqual([{ adapt_training: true }]);
    expect((await other.client.from("recovery_logs").select("hrv_ms")).data).toEqual([]);
    await coach.client.from("recovery_logs").update({ hrv_ms: 5 }).eq("client_id", cl1);
    expect((await admin().from("recovery_logs").select("hrv_ms").eq("client_id", cl1).single()).data!.hrv_ms).toBe(61);
    // Freigabe für Erholung gilt nicht für Zyklusdaten
    expect((await coach.client.from("cycle_entries").select("id")).data).toEqual([]);
    await flag(false);
    expect((await coach.client.from("recovery_logs").select("hrv_ms")).data).toEqual([]);
    expect((await c1.client.from("recovery_logs").select("hrv_ms")).data).toEqual([]);
    expect((await c1.client.rpc("recovery_module_enabled")).data).toBe(false);
    await flag(true);
    await c1.client.from("health_shares").delete().eq("id", share.data!.id);
    expect((await coach.client.from("recovery_logs").select("hrv_ms")).data).toEqual([]);
  });

  it("Schlüssel für den Kurzbefehl: nur Hash, nur eigene, Eingang nur mit Service-Rolle", async () => {
    const h = hash(`rcv_${randomUUID()}`);
    expect((await c2.client.rpc("set_recovery_token", { p_client: cl1, p_hash: h })).error).not.toBeNull();
    expect((await coach.client.rpc("set_recovery_token", { p_client: cl1, p_hash: h })).error).not.toBeNull();
    expect((await c1.client.rpc("set_recovery_token", { p_client: cl1, p_hash: h })).error).toBeNull();
    // Tabelle selbst ist nicht lesbar, Status nur für den Kunden
    expect((await c1.client.from("recovery_ingest_tokens").select("token_hash")).error).not.toBeNull();
    expect((await c1.client.rpc("recovery_token_status", { p_client: cl1 })).data).toHaveLength(1);
    expect((await coach.client.rpc("recovery_token_status", { p_client: cl1 })).data).toEqual([]);
    // Angemeldete Nutzer dürfen den Eingang nicht direkt aufrufen
    expect((await c1.client.rpc("recovery_ingest", { p_hash: h, p_day: today(), p_sleep: 300, p_rhr: null as never, p_hrv: null as never })).error).not.toBeNull();
    expect((await admin().rpc("recovery_ingest", { p_hash: hash("falsch"), p_day: today(), p_sleep: 300, p_rhr: null as never, p_hrv: null as never })).data).toBe("invalid");
    expect((await admin().rpc("recovery_ingest", { p_hash: h, p_day: "2020-01-01", p_sleep: 300, p_rhr: null as never, p_hrv: null as never })).data).toBe("day");
    // Fehlende Felder lassen vorhandene Werte stehen
    expect((await admin().rpc("recovery_ingest", { p_hash: h, p_day: today(), p_sleep: 300, p_rhr: null as never, p_hrv: null as never })).data).toBe("ok");
    const after = (await c1.client.from("recovery_logs").select("sleep_minutes, resting_hr, hrv_ms, source").eq("log_date", today()).single()).data;
    expect(after).toEqual({ sleep_minutes: 300, resting_hr: 52, hrv_ms: 61, source: "apple_health" });
    expect((await c1.client.rpc("recovery_token_status", { p_client: cl1 })).data![0].last_used_at).not.toBeNull();
    await flag(false);
    expect((await admin().rpc("recovery_ingest", { p_hash: h, p_day: today(), p_sleep: 400, p_rhr: null as never, p_hrv: null as never })).data).toBe("off");
    await flag(true);
    await c1.client.rpc("revoke_recovery_token", { p_client: cl1 });
    expect((await admin().rpc("recovery_ingest", { p_hash: h, p_day: today(), p_sleep: 400, p_rhr: null as never, p_hrv: null as never })).data).toBe("invalid");
  });

  it("App-Schlüssel (iPhone-Hintergrund) neben dem Kurzbefehl: getrennt widerrufbar", async () => {
    const short = hash(`rcv_${randomUUID()}`), app = hash(`rcv_${randomUUID()}`);
    expect((await c2.client.rpc("set_recovery_app_token", { p_client: cl1, p_hash: app })).error).not.toBeNull();
    expect((await coach.client.rpc("set_recovery_app_token", { p_client: cl1, p_hash: app })).error).not.toBeNull();
    expect((await c1.client.rpc("set_recovery_app_token", { p_client: cl1, p_hash: app })).error).toBeNull();
    // Nur App-Schlüssel: Kurzbefehl-Status bleibt leer
    expect((await c1.client.rpc("recovery_token_status", { p_client: cl1 })).data).toEqual([]);
    expect((await c1.client.rpc("set_recovery_token", { p_client: cl1, p_hash: short })).error).toBeNull();
    const ingest = (h: string) => admin().rpc("recovery_ingest", { p_hash: h, p_day: today(), p_sleep: 410, p_rhr: null as never, p_hrv: null as never });
    expect((await ingest(app)).data).toBe("ok");
    expect((await ingest(short)).data).toBe("ok");
    await c1.client.rpc("revoke_recovery_token", { p_client: cl1 });
    expect((await ingest(short)).data).toBe("invalid");
    expect((await ingest(app)).data).toBe("ok");
    expect((await c2.client.rpc("revoke_recovery_app_token", { p_client: cl1 })).error).not.toBeNull();
    await c1.client.rpc("revoke_recovery_app_token", { p_client: cl1 });
    expect((await ingest(app)).data).toBe("invalid");
    expect((await admin().from("recovery_ingest_tokens").select("client_id").eq("client_id", cl1)).data).toEqual([]);
  });

  it("Live-Puls der Watch: nur mit App-Schlüssel, Coach nur mit Freigabe, Ende setzt ended_at", async () => {
    const app = hash(`rcv_${randomUUID()}`);
    await c1.client.rpc("set_recovery_app_token", { p_client: cl1, p_hash: app });
    const send = (h: string, bpm: number | null, end = false) => admin().rpc("live_pulse_ingest", { p_hash: h, p_bpm: bpm as number, p_started: null as never, p_end: end });
    expect((await c1.client.rpc("live_pulse_ingest", { p_hash: app, p_bpm: 120, p_started: null as never, p_end: false })).error).not.toBeNull();
    expect((await send(hash("falsch"), 120)).data).toBe("invalid");
    expect((await send(app, 20)).data).toBe("invalid");
    expect((await send(app, 131)).data).toBe("ok");
    expect((await c1.client.from("live_pulse").select("bpm").eq("client_id", cl1).single()).data).toEqual({ bpm: 131 });
    expect((await coach.client.from("live_pulse").select("bpm").eq("client_id", cl1)).data).toEqual([]);
    expect((await c2.client.from("live_pulse").select("bpm").eq("client_id", cl1)).data).toEqual([]);
    await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "recovery" });
    expect((await coach.client.from("live_pulse").select("bpm").eq("client_id", cl1).single()).data).toEqual({ bpm: 131 });
    expect((await other.client.from("live_pulse").select("bpm").eq("client_id", cl1)).data).toEqual([]);
    expect((await send(app, null, true)).data).toBe("ok");
    expect((await admin().from("live_pulse").select("ended_at").eq("client_id", cl1).single()).data!.ended_at).not.toBeNull();
    await c1.client.from("health_shares").delete().eq("client_id", cl1).eq("module", "recovery");
    await c1.client.rpc("revoke_recovery_app_token", { p_client: cl1 });
  });

  it("Löschen entfernt Werte, Schlüssel, Freigaben und Einwilligung", async () => {
    await c1.client.rpc("set_recovery_token", { p_client: cl1, p_hash: hash(`rcv_${randomUUID()}`) });
    await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "recovery" });
    expect((await c1.client.rpc("delete_recovery_data")).data).toBe(1);
    for (const table of ["recovery_logs", "recovery_settings", "recovery_ingest_tokens", "live_pulse"] as const) {
      expect((await admin().from(table).select("client_id").eq("client_id", cl1)).data).toEqual([]);
    }
    expect((await admin().from("health_shares").select("id").eq("client_id", cl1).eq("module", "recovery")).data).toEqual([]);
  });
});
