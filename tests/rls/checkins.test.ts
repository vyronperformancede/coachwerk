import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Check-ins und private Dateiablage. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string, templateA: string;

// 1×1-PNG (synthetisch)
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

const QUESTIONS = [
  { key: "weight", kind: "number", label: "Körpergewicht", required: true, config: { min: 20, max: 400, unit: "kg" }, metric_key: "weight" },
  { key: "energy", kind: "scale", label: "Energie", required: true, config: { min: 1, max: 10 } },
  { key: "plan", kind: "yes_no", label: "Plan umgesetzt?", required: false },
  { key: "mood", kind: "single_choice", label: "Stimmung", config: { choices: ["gut", "mittel", "schlecht"] } },
  { key: "notes", kind: "long_text", label: "Anmerkungen" },
  { key: "front", kind: "photo", label: "Vorderansicht" },
];

async function uploadFile(u: TestUser, org: string, client: string, purpose = "checkin") {
  const id = randomUUID();
  const path = `${org}/${client}/${purpose}/${id}.png`;
  const ins = await u.client.from("files").insert({ id, organization_id: org, client_id: client, uploaded_by: u.id, purpose, path, mime_type: "image/png", size_bytes: PNG.length });
  if (ins.error) return { id, path, error: ins.error };
  const up = await u.client.storage.from("client-files").upload(path, PNG, { contentType: "image/png" });
  if (up.error) return { id, path, error: up.error };
  const st = await u.client.from("files").update({ status: "ready" }).eq("id", id);
  return { id, path, error: st.error };
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["c-ownerA", "c-ownerB", "c-clientA", "c-clientA2", "c-coachA", "c-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Check-in A", p_slug: slug("ci-a") })).data as string;
  await (ownerB.client.rpc("create_organization", { p_name: "Check-in B", p_slug: slug("ci-b") }));
  for (const [u, id] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  // Coach betreut nur A1, Mitarbeiter (staff) hat kein Check-in-Recht
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
  const t = await coachA.client.rpc("save_checkin_template", { p_org: orgA, p_template: null, p_name: "Wöchentlich", p_description: "", p_questions: QUESTIONS });
  expect(t.error).toBeNull();
  templateA = t.data as string;
});

describe("Check-in-Vorlagen", () => {
  it("fremde Organisation und Mitarbeiter ohne Recht können keine Vorlagen anlegen oder lesen", async () => {
    expect((await ownerB.client.rpc("save_checkin_template", { p_org: orgA, p_template: null, p_name: "x", p_description: "", p_questions: QUESTIONS })).error).not.toBeNull();
    expect((await staffA.client.rpc("save_checkin_template", { p_org: orgA, p_template: null, p_name: "x", p_description: "", p_questions: QUESTIONS })).error).not.toBeNull();
    expect((await ownerB.client.from("checkin_templates").select("id").eq("id", templateA)).data).toEqual([]);
    expect((await clientA.client.from("checkin_questions").select("id").eq("template_id", templateA)).data).toEqual([]);
  });
});

describe("Check-ins", () => {
  let checkinId: string;

  it("Zeitplan erzeugt fälligen Check-in idempotent, nur für berechtigte Personen", async () => {
    const s = await coachA.client.from("checkin_schedules").insert({ organization_id: orgA, client_id: clientRowA, template_id: templateA, interval_days: 7, start_date: "2026-01-05" });
    expect(s.error).toBeNull();
    // Coach ohne Zuordnung zu A2 darf dort keinen Zeitplan anlegen
    const s2 = await coachA.client.from("checkin_schedules").insert({ organization_id: orgA, client_id: clientRowA2, template_id: templateA, interval_days: 7, start_date: "2026-01-05" });
    expect(s2.error).not.toBeNull();
    expect((await clientA2.client.rpc("sync_due_checkins", { p_client: clientRowA })).error).not.toBeNull();
    const first = await clientA.client.rpc("sync_due_checkins", { p_client: clientRowA });
    expect(first.error).toBeNull();
    expect(first.data).toBe(1);
    expect((await clientA.client.rpc("sync_due_checkins", { p_client: clientRowA })).data).toBe(0);
    const { data } = await clientA.client.from("checkins").select("id, due_date, status").eq("client_id", clientRowA);
    expect(data).toHaveLength(1);
    // Fälligkeitsdatum liegt auf dem Wochentag des Starttags (Montag)
    expect(new Date(`${data![0].due_date}T12:00:00Z`).getUTCDay()).toBe(1);
    checkinId = data![0].id;
    expect((await clientA2.client.from("checkins").select("id").eq("id", checkinId)).data).toEqual([]);
    expect((await ownerB.client.from("checkins").select("id").eq("id", checkinId)).data).toEqual([]);
    expect((await staffA.client.from("checkins").select("id").eq("id", checkinId)).data).toEqual([]);
  });

  it("Systemjob ist nur für den Service-Role-Schlüssel aufrufbar", async () => {
    expect((await ownerA.client.rpc("generate_due_checkins")).error).not.toBeNull();
    expect((await admin().rpc("generate_due_checkins")).error).toBeNull();
  });

  it("Kunde reicht ein; Pflichtfelder, Wertebereiche und Auswahl werden geprüft", async () => {
    const missing = await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { energy: 5 }, p_note: "", p_call_requested: false, p_final: true });
    expect(missing.error?.message).toContain("answer_required:weight");
    // Entwurf ohne Pflichtfelder ist erlaubt
    expect((await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { energy: 5 }, p_note: "", p_call_requested: false, p_final: false })).error).toBeNull();
    const range = await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { weight: 80, energy: 11 }, p_note: "", p_call_requested: false, p_final: true });
    expect(range.error?.message).toContain("answer_range:energy");
    const choice = await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { weight: 80, energy: 5, mood: ["super"] }, p_note: "", p_call_requested: false, p_final: true });
    expect(choice.error?.message).toContain("answer_invalid:mood");
    // Anderer Kunde kann nicht einreichen
    expect((await clientA2.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { weight: 80, energy: 5 }, p_note: "", p_call_requested: false, p_final: true })).error).not.toBeNull();
  });

  it("Fotos: nur eigene, private Dateien; Fremde erhalten keinen Zugriff", async () => {
    const own = await uploadFile(clientA, orgA, clientRowA);
    expect(own.error).toBeNull();
    // Datei eines anderen Kunden (A2) kann nicht angehängt werden
    const other = await uploadFile(clientA2, orgA, clientRowA2);
    expect(other.error).toBeNull();
    const bad = await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { weight: 80, energy: 5, front: [other.id] }, p_note: "", p_call_requested: false, p_final: true });
    expect(bad.error?.message).toContain("file_not_allowed");

    const ok = await clientA.client.rpc("submit_checkin", {
      p_checkin: checkinId, p_answers: { weight: 80.4, energy: 7, plan: true, mood: ["gut"], notes: " Gute Woche ", front: [own.id] }, p_note: "Bitte Rückruf", p_call_requested: true, p_final: true,
    });
    expect(ok.error).toBeNull();
    const { data: answers } = await coachA.client.from("checkin_answers").select("question_key, value_number, value_text").eq("checkin_id", checkinId).order("question_key");
    expect(answers?.find((a) => a.question_key === "weight")?.value_number).toBe(80.4);
    expect(answers?.find((a) => a.question_key === "notes")?.value_text).toBe("Gute Woche");

    // Signierte URL: Kunde und Coach ja, fremde Org, anderer Kunde und Mitarbeiter ohne Zuordnung nein
    expect((await clientA.client.storage.from("client-files").createSignedUrl(own.path, 60)).error).toBeNull();
    expect((await coachA.client.storage.from("client-files").createSignedUrl(own.path, 60)).error).toBeNull();
    for (const u of [ownerB, clientA2, staffA]) {
      expect((await u.client.storage.from("client-files").createSignedUrl(own.path, 60)).error).not.toBeNull();
      expect((await u.client.from("files").select("id").eq("id", own.id)).data).toEqual([]);
    }
    // Upload in fremden Pfad ohne passende Metadaten scheitert
    const rogue = await clientA2.client.storage.from("client-files").upload(`${orgA}/${clientRowA}/checkin/${randomUUID()}.png`, PNG, { contentType: "image/png" });
    expect(rogue.error).not.toBeNull();
    // Metadaten für fremden Kunden anlegen scheitert
    expect((await uploadFile(clientA2, orgA, clientRowA)).error).not.toBeNull();
  });

  it("Kunde kann Status und Inhalte nicht direkt ändern; Coach-Feedback markiert als bearbeitet", async () => {
    const direct = await clientA.client.from("checkins").update({ status: "completed" }).eq("id", checkinId).select("id");
    expect(direct.data ?? []).toEqual([]);
    const tamper = await coachA.client.from("checkins").update({ client_note: "geändert" }).eq("id", checkinId);
    expect(tamper.error?.message).toContain("column_protected");
    const fb = await coachA.client.from("checkin_feedback").insert({ organization_id: orgA, checkin_id: checkinId, client_id: clientRowA, author_id: coachA.id, body: "Starke Woche" });
    expect(fb.error).toBeNull();
    const { data } = await clientA.client.from("checkins").select("status, reviewed_by").eq("id", checkinId).single();
    expect(data?.status).toBe("reviewed");
    expect(data?.reviewed_by).toBe(coachA.id);
    expect((await clientA.client.from("checkin_feedback").select("body").eq("checkin_id", checkinId)).data).toHaveLength(1);
    // Nach Bearbeitung ist der Check-in für den Kunden gesperrt
    const late = await clientA.client.rpc("submit_checkin", { p_checkin: checkinId, p_answers: { weight: 81, energy: 5 }, p_note: "", p_call_requested: false, p_final: true });
    expect(late.error?.message).toContain("checkin_locked");
    // Kunde kann kein Feedback schreiben, fremde Org auch nicht
    expect((await clientA.client.from("checkin_feedback").insert({ organization_id: orgA, checkin_id: checkinId, client_id: clientRowA, author_id: clientA.id, body: "x" })).error).not.toBeNull();
    expect((await ownerB.client.from("checkin_feedback").insert({ organization_id: orgA, checkin_id: checkinId, client_id: clientRowA, author_id: ownerB.id, body: "x" })).error).not.toBeNull();
    const done = await coachA.client.from("checkins").update({ status: "completed", needs_followup: true }).eq("id", checkinId).select("completed_at");
    expect(done.data?.[0]?.completed_at).not.toBeNull();
  });

  it("Einzel-Check-in anfordern nur mit Recht und Zuordnung", async () => {
    expect((await coachA.client.rpc("request_checkin", { p_client: clientRowA, p_template: templateA, p_due: "2026-02-01" })).error).toBeNull();
    expect((await coachA.client.rpc("request_checkin", { p_client: clientRowA2, p_template: templateA, p_due: "2026-02-01" })).error).not.toBeNull();
    expect((await ownerB.client.rpc("request_checkin", { p_client: clientRowA, p_template: templateA, p_due: "2026-02-01" })).error).not.toBeNull();
  });
});
