import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Lead-Management und öffentliche Bewerbung. */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, staffA: TestUser, assistA: TestUser, clientA: TestUser;
let orgA: string, orgSlugA: string, formId: string, typeId: string, leadId: string, token: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);

const questions = [
  { key: "goal", label: "Ziel", kind: "single_choice", required: true, options: ["Kraft", "Ausdauer"] },
  { key: "days", label: "Tage", kind: "number", required: false },
  { key: "note", label: "Notiz", kind: "long_text", required: false },
];
const submit = (over: Record<string, unknown> = {}) =>
  anon().rpc("submit_lead", {
    p_org_slug: orgSlugA, p_form_slug: "bewerbung", p_first_name: "Test", p_last_name: "Lead",
    p_email: `lead-${randomUUID().slice(0, 6)}@test.coachwerk.invalid`, p_phone: null,
    p_answers: { goal: "Kraft", days: 3 }, p_privacy_consent: true, p_adult: true, p_source: "instagram", p_referral: null, ...over,
  });

beforeAll(async () => {
  [ownerA, ownerB, coachA, staffA, assistA, clientA] = await Promise.all(
    ["l-ownerA", "l-ownerB", "l-coachA", "l-staffA", "l-assistA", "l-clientA"].map(createUser),
  );
  orgSlugA = slug("leads-a");
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Leads A", p_slug: orgSlugA })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Leads B", p_slug: slug("leads-b") });
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: coachA.id, role: "coach" },
    { organization_id: orgA, user_id: staffA.id, role: "staff" },
    { organization_id: orgA, user_id: assistA.id, role: "assistant_coach" },
    { organization_id: orgA, user_id: clientA.id, role: "client" },
  ]);
  typeId = randomUUID();
  await admin().from("appointment_types").insert({ id: typeId, organization_id: orgA, name: "Erstgespräch", duration_min: 30, min_notice_hours: 0 });
  await admin().from("availability_rules").insert([0, 1, 2, 3, 4, 5, 6].map((d) => ({ organization_id: orgA, user_id: coachA.id, weekday: d, start_time: "08:00", end_time: "20:00" })));
});

describe("Formulare", () => {
  it("nur Team mit Lead-Recht verwaltet Formulare", async () => {
    formId = randomUUID();
    expect((await coachA.client.from("lead_forms").insert({ id: formId, organization_id: orgA, slug: "bewerbung", title: "Bewerbung", questions, booking_type_id: typeId, booking_host_id: coachA.id })).error).toBeNull();
    for (const u of [staffA, assistA, clientA, ownerB]) {
      expect((await u.client.from("lead_forms").insert({ organization_id: orgA, slug: "x", title: "x" })).error).not.toBeNull();
      expect((await u.client.from("lead_forms").select("id").eq("id", formId)).data).toEqual([]);
    }
    // Gastgeber muss Teammitglied sein
    expect((await coachA.client.from("lead_forms").insert({ organization_id: orgA, slug: "y", title: "y", booking_type_id: typeId, booking_host_id: clientA.id })).error).not.toBeNull();
  });

  it("öffentliches Formular ist anonym lesbar, inaktive nicht", async () => {
    const res = await anon().rpc("public_lead_form", { p_org_slug: orgSlugA, p_form_slug: "bewerbung" });
    expect(res.data?.title).toBe("Bewerbung");
    expect(res.data?.booking).toBe(true);
    expect((await anon().from("lead_forms").select("id")).data ?? []).toEqual([]);
    expect((await anon().from("leads").select("id")).data ?? []).toEqual([]);
    expect((await anon().rpc("public_lead_form", { p_org_slug: orgSlugA, p_form_slug: "gibtsnicht" })).data).toBeNull();
  });
});

describe("Öffentliche Bewerbung", () => {
  it("prüft Einwilligung, Volljährigkeit, Pflicht- und Auswahlfragen", async () => {
    expect((await submit({ p_privacy_consent: false })).error?.message).toContain("consent_required");
    expect((await submit({ p_adult: false })).error?.message).toContain("adult_required");
    expect((await submit({ p_answers: { days: 3 } })).error?.message).toContain("answer_required:goal");
    expect((await submit({ p_answers: { goal: "Fliegen" } })).error?.message).toContain("answer_invalid:goal");
    expect((await submit({ p_answers: { goal: "Kraft", days: "drei" } })).error?.message).toContain("answer_invalid:days");
    expect((await submit({ p_email: "kein-mail" })).error?.message).toContain("invalid_email");
  });

  it("Einreichung legt Lead an, unbekannte Felder werden verworfen, Token für Erstgespräch", async () => {
    const email = `ok-${randomUUID().slice(0, 6)}@test.coachwerk.invalid`;
    const res = await submit({ p_email: email, p_answers: { goal: "Kraft", days: 4, hacker: "<script>" } });
    expect(res.error).toBeNull();
    token = res.data.booking_token;
    expect(token).toMatch(/^[0-9a-f]{48}$/);
    const lead = await coachA.client.from("leads").select("id, status, source, answers, booking_token_hash").eq("email", email).single();
    leadId = lead.data!.id;
    expect(lead.data!.status).toBe("new");
    expect(lead.data!.source).toBe("instagram");
    expect(lead.data!.answers).toEqual({ goal: "Kraft", days: 4 });
    expect(lead.data!.booking_token_hash).not.toBe(token);
  });

  it("drosselt Mehrfacheinreichungen derselben E-Mail", async () => {
    const email = `spam-${randomUUID().slice(0, 6)}@test.coachwerk.invalid`;
    for (let i = 0; i < 3; i++) expect((await submit({ p_email: email })).error).toBeNull();
    expect((await submit({ p_email: email })).error?.message).toContain("rate_limited");
  });

  it("Erstgespräch per Token buchen, Token danach ungültig", async () => {
    expect((await anon().rpc("lead_available_slots", { p_token: "f".repeat(48), p_from: day(2), p_to: day(2) })).error?.message).toContain("token_invalid");
    const slots = await anon().rpc("lead_available_slots", { p_token: token, p_from: day(2), p_to: day(2) });
    expect(slots.error).toBeNull();
    expect(slots.data!.length).toBeGreaterThan(3);
    expect((await anon().rpc("lead_book_call", { p_token: token, p_start: `${day(2)}T03:17:00Z` })).error?.message).toContain("slot_unavailable");
    expect((await anon().rpc("lead_book_call", { p_token: token, p_start: slots.data![0].starts_at })).error).toBeNull();
    expect((await anon().rpc("lead_book_call", { p_token: token, p_start: slots.data![1].starts_at })).error?.message).toContain("token_invalid");
    const lead = await coachA.client.from("leads").select("status").eq("id", leadId).single();
    expect(lead.data!.status).toBe("call_scheduled");
    const appts = await coachA.client.from("appointments").select("kind, lead_id").eq("lead_id", leadId);
    expect(appts.data).toEqual([{ kind: "consultation", lead_id: leadId }]);
    expect((await clientA.client.from("appointments").select("id").eq("lead_id", leadId)).data).toEqual([]);
  });
});

describe("Pipeline", () => {
  it("Lead-Recht isoliert Daten", async () => {
    for (const u of [staffA, assistA, clientA, ownerB]) expect((await u.client.from("leads").select("id").eq("id", leadId)).data).toEqual([]);
    expect((await ownerA.client.from("leads").select("id").eq("id", leadId)).data).toHaveLength(1);
  });

  it("Statuswechsel wird protokolliert, geschützte Felder bleiben", async () => {
    expect((await coachA.client.from("leads").update({ status: "offer_sent", follow_up_at: day(5) }).eq("id", leadId)).error).toBeNull();
    const acts = await coachA.client.from("lead_activities").select("kind, body").eq("lead_id", leadId).eq("kind", "status");
    expect(acts.data?.some((a) => a.body === "call_scheduled → offer_sent")).toBe(true);
    expect((await coachA.client.from("leads").update({ answers: { goal: "x" } }).eq("id", leadId)).error).not.toBeNull();
    expect((await coachA.client.from("leads").insert({ organization_id: orgA, first_name: "X", converted_client_id: randomUUID() })).error).not.toBeNull();
  });

  it("Aktivitäten: Notizen ja, System-/Statuseinträge nicht fälschbar", async () => {
    expect((await coachA.client.from("lead_activities").insert({ organization_id: orgA, lead_id: leadId, kind: "note", body: "Ruft Freitag zurück", created_by: coachA.id })).error).toBeNull();
    expect((await coachA.client.from("lead_activities").insert({ organization_id: orgA, lead_id: leadId, kind: "system", body: "converted", created_by: coachA.id })).error).not.toBeNull();
    expect((await coachA.client.from("lead_activities").insert({ organization_id: orgA, lead_id: leadId, kind: "note", body: "fremd", created_by: ownerA.id })).error).not.toBeNull();
  });

  it("Umwandlung in Kunden, Zuweisung an den Coach, idempotent", async () => {
    expect((await staffA.client.rpc("convert_lead", { p_lead: leadId })).error).not.toBeNull();
    const res = await coachA.client.rpc("convert_lead", { p_lead: leadId });
    expect(res.error).toBeNull();
    const clientId = res.data as string;
    expect((await coachA.client.from("clients").select("status").eq("id", clientId).single()).data?.status).toBe("onboarding");
    expect((await coachA.client.rpc("convert_lead", { p_lead: leadId })).data).toBe(clientId);
    const lead = await coachA.client.from("leads").select("status, converted_client_id").eq("id", leadId).single();
    expect(lead.data).toEqual({ status: "won", converted_client_id: clientId });
    // gewonnene Leads bleiben bearbeitbar (z. B. Wiedervorlage)
    expect((await coachA.client.from("leads").update({ follow_up_at: null }).eq("id", leadId)).error).toBeNull();
  });

  it("Auswertung nur mit Lead-Recht", async () => {
    const stats = await coachA.client.rpc("lead_stats", { p_org: orgA, p_since: day(-30) });
    expect(stats.error).toBeNull();
    expect(stats.data.won).toBe(1);
    expect(stats.data.total).toBeGreaterThanOrEqual(4);
    expect((await staffA.client.rpc("lead_stats", { p_org: orgA, p_since: day(-30) })).error).not.toBeNull();
  });

  it("Empfehlungscode wird erkannt und Quelle gesetzt", async () => {
    expect((await coachA.client.from("referral_codes").insert({ organization_id: orgA, code: "FREUND-24", label: "Freunde" })).error).toBeNull();
    const email = `ref-${randomUUID().slice(0, 6)}@test.coachwerk.invalid`;
    expect((await submit({ p_email: email, p_source: null, p_referral: " freund-24 " })).error).toBeNull();
    const lead = await coachA.client.from("leads").select("source, referral_code_id").eq("email", email).single();
    expect(lead.data!.source).toBe("referral");
    expect(lead.data!.referral_code_id).not.toBeNull();
  });
});
