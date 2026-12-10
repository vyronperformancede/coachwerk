import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten: Nährwerte sind frei gewählte Testwerte, keine realen Produktangaben. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, nutriA: TestUser, coachA: TestUser;
let orgA: string, orgB: string, clientRowA: string, clientRowA2: string, planA: string, versionA: string, foodA: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, nutriA, coachA] = await Promise.all(["n-ownerA", "n-ownerB", "n-clientA", "n-clientA2", "n-nutriA", "n-coachA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Ernährung A", p_slug: slug("nu-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Ernährung B", p_slug: slug("nu-b") })).data as string;
  for (const [u, id] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  const nm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: nutriA.id, role: "nutrition_coach" }).select("id").single();
  // Ernährungscoach betreut nur Kunde A1 (sieht A2 nicht)
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: nm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "assistant_coach" });
  foodA = randomUUID();
  const f = await ownerA.client.from("foods").insert({ id: foodA, organization_id: orgA, name: "Testlebensmittel", kcal: 100, protein_g: 10, carbs_g: 10, fat_g: 2 });
  expect(f.error).toBeNull();
  const p = await nutriA.client.rpc("create_nutrition_plan", { p_org: orgA, p_name: "Aufbau" });
  expect(p.error).toBeNull();
  planA = p.data as string;
  versionA = (await nutriA.client.from("nutrition_plan_versions").select("id").eq("plan_id", planA).single()).data!.id;
});

describe("Lebensmittel", () => {
  it("fremde Organisation sieht keine Lebensmittel", async () => {
    expect((await ownerB.client.from("foods").select("id").eq("id", foodA)).data).toEqual([]);
    expect((await clientA.client.from("foods").select("id").eq("id", foodA)).data).toHaveLength(1);
  });
  it("Kunde legt eigenes Lebensmittel an, das andere Kunden nicht sehen", async () => {
    const id = randomUUID();
    const ins = await clientA.client.from("foods").insert({ id, organization_id: orgA, owner_client_id: clientRowA, name: "Eigenes", kcal: 50 });
    expect(ins.error).toBeNull();
    expect((await clientA2.client.from("foods").select("id").eq("id", id)).data).toEqual([]);
    // Kunde kann kein Org-Lebensmittel anlegen
    const org = await clientA.client.from("foods").insert({ organization_id: orgA, name: "Hack" });
    expect(org.error).not.toBeNull();
    // ... und keines für einen anderen Kunden
    const other = await clientA.client.from("foods").insert({ organization_id: orgA, owner_client_id: clientRowA2, name: "Hack" });
    expect(other.error).not.toBeNull();
  });
  it("Assistenzcoach ohne Ernährungsrecht kann keine Lebensmittel anlegen", async () => {
    const r = await coachA.client.from("foods").insert({ organization_id: orgA, name: "Nope" });
    expect(r.error).not.toBeNull();
  });
});

describe("Ernährungspläne", () => {
  it("Struktur speichern, veröffentlichen, danach unveränderlich", async () => {
    const s = await nutriA.client.rpc("save_nutrition_structure", {
      p_version: versionA,
      p_structure: [{ name: "Trainingstag", kind: "training", weekdays: [0, 2, 4], kcal_target: 2500, meals: [{ slot: "breakfast", items: [{ food_id: foodA, amount: 80 }] }] }],
    });
    expect(s.error).toBeNull();
    expect((await nutriA.client.rpc("publish_nutrition_version", { p_version: versionA })).error).toBeNull();
    const again = await nutriA.client.rpc("save_nutrition_structure", { p_version: versionA, p_structure: [] });
    expect(again.error?.message).toContain("version_not_draft");
  });
  it("fremde Organisation kann Plan weder lesen noch ändern; fremde Lebensmittel sind gesperrt", async () => {
    expect((await ownerB.client.from("nutrition_plans").select("id").eq("id", planA)).data).toEqual([]);
    expect((await ownerB.client.rpc("create_nutrition_plan", { p_org: orgA, p_name: "x" })).error).not.toBeNull();
    const foreign = randomUUID();
    await admin().from("foods").insert({ id: foreign, organization_id: orgB, name: "Fremd" });
    const draft = (await nutriA.client.rpc("create_nutrition_draft", { p_plan: planA })).data as string;
    const r = await nutriA.client.rpc("save_nutrition_structure", { p_version: draft, p_structure: [{ name: "T", meals: [{ items: [{ food_id: foreign, amount: 10 }] }] }] });
    expect(r.error?.message).toContain("food_not_allowed");
  });
  it("Kunde sieht nur zugewiesene, veröffentlichte Pläne", async () => {
    expect((await clientA.client.from("nutrition_plans").select("id")).data).toEqual([]);
    const a = await nutriA.client.from("nutrition_assignments").insert({ organization_id: orgA, plan_id: planA, client_id: clientRowA, start_date: "2026-01-01" });
    expect(a.error).toBeNull();
    expect((await clientA.client.from("nutrition_plans").select("id")).data).toHaveLength(1);
    const { data: versions } = await clientA.client.from("nutrition_plan_versions").select("status").eq("plan_id", planA);
    expect(versions!.every((v) => v.status === "published")).toBe(true);
    expect((await clientA2.client.from("nutrition_plans").select("id")).data).toEqual([]);
    // Nicht zugewiesener Kunde: Ernährungscoach darf keinen Plan zuweisen
    const b = await nutriA.client.from("nutrition_assignments").insert({ organization_id: orgA, plan_id: planA, client_id: clientRowA2, start_date: "2026-01-01" });
    expect(b.error).not.toBeNull();
  });
});

describe("Ernährungsprotokoll", () => {
  it("Kunde protokolliert nur für sich; andere Kunden und fremde Orgs sehen nichts", async () => {
    const id = randomUUID();
    const ins = await clientA.client.from("nutrition_logs").insert({ id, organization_id: orgA, client_id: clientRowA, log_date: "2026-12-10", name: "Test", amount: 100, kcal: 100 });
    expect(ins.error).toBeNull();
    const foreign = await clientA.client.from("nutrition_logs").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, log_date: "2026-12-10", name: "x", amount: 1 });
    expect(foreign.error).not.toBeNull();
    expect((await clientA2.client.from("nutrition_logs").select("id").eq("id", id)).data).toEqual([]);
    expect((await ownerB.client.from("nutrition_logs").select("id").eq("id", id)).data).toEqual([]);
    expect((await ownerA.client.from("nutrition_logs").select("id").eq("id", id)).data).toHaveLength(1);
    // Team kann Protokolle des Kunden nicht verfälschen
    const upd = await ownerA.client.from("nutrition_logs").update({ kcal: 1 }).eq("id", id).select();
    expect(upd.data ?? []).toEqual([]);
  });
  it("Wasser, Einstellungen und Feedback", async () => {
    expect((await clientA.client.from("water_logs").upsert({ client_id: clientRowA, organization_id: orgA, log_date: "2026-12-10", ml: 750 })).error).toBeNull();
    // Allergien nur mit Einwilligung
    const noConsent = await clientA.client.from("client_nutrition_settings").upsert({ client_id: clientRowA, organization_id: orgA, allergies: "Testangabe" });
    expect(noConsent.error).not.toBeNull();
    const ok = await clientA.client.from("client_nutrition_settings").upsert({ client_id: clientRowA, organization_id: orgA, allergies: "Testangabe", allergies_consent_at: new Date().toISOString(), hide_calories: true });
    expect(ok.error).toBeNull();
    expect((await ownerB.client.from("client_nutrition_settings").select("client_id").eq("client_id", clientRowA)).data).toEqual([]);
    const fb = await nutriA.client.from("nutrition_feedback").insert({ organization_id: orgA, client_id: clientRowA, log_date: "2026-12-10", author_id: nutriA.id, body: "Gut umgesetzt" });
    expect(fb.error).toBeNull();
    expect((await clientA.client.from("nutrition_feedback").select("body")).data).toHaveLength(1);
    const fake = await clientA.client.from("nutrition_feedback").insert({ organization_id: orgA, client_id: clientRowA, log_date: "2026-12-10", author_id: clientA.id, body: "Selbstlob" });
    expect(fake.error).not.toBeNull();
  });
});
