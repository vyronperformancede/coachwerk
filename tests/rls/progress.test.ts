import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Fortschritt (Messwerte, Ziele, Bilder). */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

async function photoFile(u: TestUser, client: string, purpose = "progress_photo") {
  const id = randomUUID();
  const path = `${orgA}/${client}/${purpose}/${id}.png`;
  await u.client.from("files").insert({ id, organization_id: orgA, client_id: client, uploaded_by: u.id, purpose, path, mime_type: "image/png", size_bytes: PNG.length });
  await u.client.storage.from("client-files").upload(path, PNG, { contentType: "image/png" });
  await u.client.from("files").update({ status: "ready" }).eq("id", id);
  return id;
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["p-ownerA", "p-ownerB", "p-clientA", "p-clientA2", "p-coachA", "p-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Fortschritt A", p_slug: slug("pr-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Fortschritt B", p_slug: slug("pr-b") });
  for (const [u, id] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
});

describe("Messwerte", () => {
  it("Kunde erfasst eigene Werte; Körperfett nur mit Quellenangabe", async () => {
    const ok = await clientA.client.from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, metric_key: "weight", measured_on: "2026-03-01", value: 82.5, created_by: clientA.id });
    expect(ok.error).toBeNull();
    const bf = await clientA.client.from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, metric_key: "body_fat", measured_on: "2026-03-01", value: 18, created_by: clientA.id });
    expect(bf.error).not.toBeNull();
    const bf2 = await clientA.client.from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, metric_key: "body_fat", measured_on: "2026-03-01", value: 18, source_note: "Caliper", created_by: clientA.id });
    expect(bf2.error).toBeNull();
    // Werte als Check-in-Quelle vortäuschen ist nicht möglich
    const fake = await clientA.client.from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, metric_key: "weight", measured_on: "2026-03-02", value: 80, source: "checkin", created_by: clientA.id });
    expect(fake.error).not.toBeNull();
  });
  it("nur Kunde selbst und zugeordneter Coach sehen Werte", async () => {
    expect((await coachA.client.from("body_measurements").select("id").eq("client_id", clientRowA)).data?.length).toBeGreaterThan(0);
    for (const u of [clientA2, ownerB, staffA]) {
      expect((await u.client.from("body_measurements").select("id").eq("client_id", clientRowA)).data).toEqual([]);
    }
    const other = await clientA2.client.from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, metric_key: "weight", measured_on: "2026-03-01", value: 1, created_by: clientA2.id });
    expect(other.error).not.toBeNull();
  });
  it("eingereichter Check-in überträgt Körpermaße mit Quelle", async () => {
    const t = await coachA.client.rpc("save_checkin_template", {
      p_org: orgA, p_template: null as unknown as string, p_name: "W", p_description: "",
      p_questions: [{ key: "weight", kind: "number", label: "Gewicht", required: true, config: {}, metric_key: "weight" }],
    });
    const c = await coachA.client.rpc("request_checkin", { p_client: clientRowA, p_template: t.data as string, p_due: "2026-03-08" });
    expect((await clientA.client.rpc("submit_checkin", { p_checkin: c.data as string, p_answers: { weight: 81.2 }, p_note: "", p_call_requested: false, p_final: true })).error).toBeNull();
    const { data } = await coachA.client.from("body_measurements").select("value, source").eq("checkin_id", c.data as string);
    expect(data).toEqual([{ value: 81.2, source: "checkin" }]);
    // Check-in-Werte kann der Kunde nicht nachträglich verändern
    const upd = await clientA.client.from("body_measurements").update({ value: 70 }).eq("checkin_id", c.data as string).select("id");
    expect(upd.data ?? []).toEqual([]);
  });
});

describe("Ziele und Fortschrittsbilder", () => {
  it("Ziele: Coach legt an, Kunde sieht sie, Fremde nicht", async () => {
    const g = await coachA.client.from("goals").insert({ organization_id: orgA, client_id: clientRowA, metric_key: "weight", target_value: 78, start_value: 82.5, start_date: "2026-03-01", created_by: coachA.id });
    expect(g.error).toBeNull();
    expect((await clientA.client.from("goals").select("id")).data).toHaveLength(1);
    expect((await clientA2.client.from("goals").select("id")).data).toEqual([]);
    expect((await staffA.client.from("goals").insert({ organization_id: orgA, client_id: clientRowA, metric_key: "weight", target_value: 1, start_date: "2026-03-01" })).error).not.toBeNull();
  });
  it("Bilder: nur eigene Fotodateien; Veröffentlichungseinwilligung nur durch den Kunden", async () => {
    const fid = await photoFile(clientA, clientRowA);
    const p = await clientA.client.from("progress_photos").insert({ organization_id: orgA, client_id: clientRowA, file_id: fid, view: "front", taken_on: "2026-03-01", created_by: clientA.id }).select("id").single();
    expect(p.error).toBeNull();
    // Datei eines anderen Zwecks/Kunden ist nicht verwendbar
    const foreign = await photoFile(clientA2, clientRowA2);
    expect((await clientA2.client.from("progress_photos").insert({ organization_id: orgA, client_id: clientRowA, file_id: foreign, view: "front", taken_on: "2026-03-01", created_by: clientA2.id })).error).not.toBeNull();
    const checkinFile = await photoFile(clientA, clientRowA, "checkin");
    expect((await clientA.client.from("progress_photos").insert({ organization_id: orgA, client_id: clientRowA, file_id: checkinFile, view: "side", taken_on: "2026-03-01", created_by: clientA.id })).error).not.toBeNull();

    const coachConsent = await coachA.client.from("progress_photos").update({ publication_consent_at: new Date().toISOString() }).eq("id", p.data!.id);
    expect(coachConsent.error?.message).toContain("consent_client_only");
    expect((await clientA.client.from("progress_photos").update({ publication_consent_at: new Date().toISOString() }).eq("id", p.data!.id)).error).toBeNull();
    expect((await clientA.client.from("progress_photos").update({ publication_consent_at: null }).eq("id", p.data!.id)).error).toBeNull();

    for (const u of [clientA2, ownerB, staffA]) expect((await u.client.from("progress_photos").select("id").eq("id", p.data!.id)).data).toEqual([]);
    expect((await coachA.client.from("progress_photos").select("id").eq("id", p.data!.id)).data).toHaveLength(1);
  });
});
