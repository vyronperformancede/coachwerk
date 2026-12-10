import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Pakete und Verträge. */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, coach2A: TestUser, assistA: TestUser, clientA: TestUser, clientA2: TestUser;
let orgA: string, orgB: string, clientRowA: string, clientRowA2: string, packageId: string, templateId: string, contractId: string, sha: string;
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const BODY = "Coaching-Vertrag (ENTWURF – rechtlich prüfen)\nLeistungen: Trainingsplan, Check-ins";

beforeAll(async () => {
  [ownerA, ownerB, coachA, coach2A, assistA, clientA, clientA2] = await Promise.all(
    ["v-ownerA", "v-ownerB", "v-coachA", "v-coach2A", "v-assistA", "v-clientA", "v-clientA2"].map(createUser),
  );
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Vertrag A", p_slug: slug("vt-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Vertrag B", p_slug: slug("vt-b") })).data as string;
  for (const [u, n] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: n, user_id: u.id, status: "onboarding" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (n === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: coach2A.id, role: "coach" },
    { organization_id: orgA, user_id: assistA.id, role: "assistant_coach" },
  ]);
});

describe("Vorlagen und Pakete", () => {
  it("Vorlage: nur mit Vertragsrecht, Textänderung erhöht Version und setzt Prüfung zurück", async () => {
    templateId = randomUUID();
    expect((await coachA.client.from("contract_templates").insert({ id: templateId, organization_id: orgA, name: "Standard", body: "Text {kunde}" })).error).toBeNull();
    for (const u of [assistA, clientA, ownerB]) {
      expect((await u.client.from("contract_templates").select("id").eq("id", templateId)).data).toEqual([]);
      expect((await u.client.from("contract_templates").insert({ organization_id: orgA, name: "x", body: "y" })).error).not.toBeNull();
    }
    await coachA.client.from("contract_templates").update({ reviewed_at: new Date().toISOString() }).eq("id", templateId);
    let t = await coachA.client.from("contract_templates").select("version, reviewed_at, reviewed_by").eq("id", templateId).single();
    expect(t.data).toMatchObject({ version: 1, reviewed_by: coachA.id });
    await coachA.client.from("contract_templates").update({ body: "Neuer Text {kunde}" }).eq("id", templateId);
    t = await coachA.client.from("contract_templates").select("version, reviewed_at").eq("id", templateId).single();
    expect(t.data).toEqual({ version: 2, reviewed_at: null });
    expect((await coachA.client.from("contract_templates").update({ version: 9 }).eq("id", templateId)).error).not.toBeNull();
  });

  it("Paket: Team liest, nur Vertragsrecht schreibt, Vorlage aus fremder Org verboten", async () => {
    packageId = randomUUID();
    expect((await coachA.client.from("coaching_packages").insert({
      id: packageId, organization_id: orgA, name: "Premium 3 Monate", billing: "monthly", price_cents: 19900, duration_months: 3,
      min_term_months: 3, notice_days: 14, auto_renew: true, renewal_months: 1, services: ["Trainingsplan", "Check-ins"], max_clients: 1, template_id: templateId,
    })).error).toBeNull();
    expect((await assistA.client.from("coaching_packages").select("id").eq("id", packageId)).data).toHaveLength(1);
    expect((await assistA.client.from("coaching_packages").update({ name: "x" }).eq("id", packageId).select("id")).data ?? []).toEqual([]);
    for (const u of [clientA, ownerB]) expect((await u.client.from("coaching_packages").select("id").eq("id", packageId)).data).toEqual([]);
    const tB = randomUUID();
    await ownerB.client.from("contract_templates").insert({ id: tB, organization_id: orgB, name: "B", body: "B" });
    expect((await coachA.client.from("coaching_packages").insert({ organization_id: orgA, name: "Fremd", template_id: tB })).error).not.toBeNull();
  });
});

describe("Vertragsablauf", () => {
  it("Entwurf nur für berechtigte Coaches mit Kundenzugriff, Status nicht direkt setzbar", async () => {
    contractId = randomUUID();
    const base = { organization_id: orgA, client_id: clientRowA, package_id: packageId, template_id: templateId, title: "Premium 3 Monate", billing: "monthly" as const,
      price_cents: 19900, start_date: day(0), end_date: day(90), min_term_end: day(90), notice_days: 14, auto_renew: true, renewal_months: 1 };
    expect((await coach2A.client.from("coaching_contracts").insert({ ...base, created_by: coach2A.id })).error).not.toBeNull();
    expect((await assistA.client.from("coaching_contracts").insert({ ...base, created_by: assistA.id })).error).not.toBeNull();
    expect((await coachA.client.from("coaching_contracts").insert({ ...base, status: "active", created_by: coachA.id })).error).not.toBeNull();
    expect((await coachA.client.from("coaching_contracts").insert({ ...base, id: contractId, created_by: coachA.id })).error).toBeNull();
    expect((await coachA.client.from("coaching_contracts").update({ status: "active" }).eq("id", contractId)).error).not.toBeNull();
    // Kunde sieht Entwürfe nicht
    expect((await clientA.client.from("coaching_contracts").select("id").eq("id", contractId)).data).toEqual([]);
  });

  it("Versand erzeugt Snapshot, danach gesperrt; Kunde bestätigt nur den angezeigten Text", async () => {
    const res = await coachA.client.rpc("send_contract", { p_contract: contractId, p_body: BODY });
    expect(res.error).toBeNull();
    sha = res.data as string;
    expect(sha).toBe(createHash("sha256").update(BODY, "utf8").digest("hex"));
    expect((await coachA.client.from("coaching_contracts").update({ price_cents: 1 }).eq("id", contractId)).error?.message).toContain("contract_locked");
    expect((await coachA.client.from("coaching_contracts").update({ body: "anders" }).eq("id", contractId)).error).not.toBeNull();
    const seen = await clientA.client.from("coaching_contracts").select("status, body").eq("id", contractId).single();
    expect(seen.data).toEqual({ status: "pending", body: BODY });
    for (const u of [clientA2, coach2A, ownerB]) expect((await u.client.from("coaching_contracts").select("id").eq("id", contractId)).data).toEqual([]);
    expect((await clientA2.client.rpc("accept_contract", { p_contract: contractId, p_sha256: sha })).error).not.toBeNull();
    expect((await clientA.client.rpc("accept_contract", { p_contract: contractId, p_sha256: "0".repeat(64) })).error?.message).toContain("content_changed");
    expect((await clientA.client.rpc("accept_contract", { p_contract: contractId, p_sha256: sha })).error).toBeNull();
    const c = await clientA.client.from("coaching_contracts").select("status, accepted_by").eq("id", contractId).single();
    expect(c.data).toEqual({ status: "active", accepted_by: clientA.id });
    const client = await admin().from("clients").select("package_id, coaching_start, coaching_end").eq("id", clientRowA).single();
    expect(client.data).toEqual({ package_id: packageId, coaching_start: day(0), coaching_end: day(90) });
    const events = await clientA.client.from("contract_events").select("kind").eq("contract_id", contractId).order("created_at");
    expect(events.data?.map((e) => e.kind)).toEqual(["created", "sent", "accepted"]);
  });

  it("Paketlimit wird beim Versand geprüft", async () => {
    const id2 = randomUUID();
    await ownerA.client.from("coaching_contracts").insert({ id: id2, organization_id: orgA, client_id: clientRowA2, package_id: packageId, title: "x", billing: "monthly", start_date: day(0), created_by: ownerA.id });
    expect((await ownerA.client.rpc("send_contract", { p_contract: id2, p_body: "x" })).error?.message).toContain("package_full");
    expect((await ownerA.client.rpc("withdraw_contract", { p_contract: id2 })).error).toBeNull();
    expect((await ownerA.client.from("coaching_contracts").delete().eq("id", id2).select("id")).data).toHaveLength(1);
  });

  it("Kündigung: frühestens zum Ende der Mindestlaufzeit, nur Kunde selbst oder Team", async () => {
    expect((await clientA2.client.rpc("cancel_contract", { p_contract: contractId })).error).not.toBeNull();
    expect((await coachA.client.rpc("contract_cancel_date", { p_contract: contractId })).data).toBe(day(90));
    const res = await clientA.client.rpc("cancel_contract", { p_contract: contractId, p_reason: "Umzug" });
    expect(res.error).toBeNull();
    expect(res.data).toBe(day(90));
    expect((await clientA.client.rpc("cancel_contract", { p_contract: contractId })).error?.message).toContain("not_active");
    expect((await clientA.client.rpc("renew_contract", { p_contract: contractId, p_months: 1 })).error).not.toBeNull();
  });

  it("Verlängerung und Beenden nur durch das Team", async () => {
    const id3 = randomUUID();
    await ownerA.client.from("coaching_contracts").insert({ id: id3, organization_id: orgA, client_id: clientRowA2, title: "Basis", billing: "one_time", price_cents: 0, start_date: day(0), end_date: day(30), created_by: ownerA.id });
    const s = await ownerA.client.rpc("send_contract", { p_contract: id3, p_body: "Basis" });
    expect((await clientA2.client.rpc("accept_contract", { p_contract: id3, p_sha256: s.data as string })).error).toBeNull();
    expect((await clientA2.client.rpc("renew_contract", { p_contract: id3, p_months: 3 })).error).not.toBeNull();
    const r = await ownerA.client.rpc("renew_contract", { p_contract: id3, p_months: 3 });
    expect(r.error).toBeNull();
    expect((await clientA2.client.rpc("end_contract", { p_contract: id3 })).error).not.toBeNull();
    expect((await ownerA.client.rpc("end_contract", { p_contract: id3 })).error).toBeNull();
    expect((await ownerA.client.from("coaching_contracts").delete().eq("id", id3).select("id")).data ?? []).toEqual([]);
  });

  it("Lebenszyklus-Job nur mit Service-Role", async () => {
    expect((await coachA.client.rpc("process_contract_lifecycle")).error).not.toBeNull();
    expect((await admin().rpc("process_contract_lifecycle")).error).toBeNull();
  });
});
