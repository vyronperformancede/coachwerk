import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 2: Roadmap, Wochenberichte, Befragungen, Leistungstests, Aktivitäts-Signale – Mandantentrennung und Freigaben. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["p2-ownerA", "p2-ownerB", "p2-clientA", "p2-clientA2", "p2-coachA", "p2-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "P2 A", p_slug: slug("p2-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "P2 B", p_slug: slug("p2-b") });
  clientRowA = randomUUID(); clientRowA2 = randomUUID();
  await admin().from("clients").insert([
    { id: clientRowA, organization_id: orgA, first_name: "K1", user_id: clientA.id, status: "active" },
    { id: clientRowA2, organization_id: orgA, first_name: "K2", user_id: clientA2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: clientA.id, role: "client" },
    { organization_id: orgA, user_id: clientA2.id, role: "client" },
    { organization_id: orgA, user_id: staffA.id, role: "staff" },
  ]);
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
});

describe("Roadmap", () => {
  it("Coach plant; Kunde sieht nur sichtbare eigene Einträge; fremde Org nichts", async () => {
    expect((await coachA.client.from("roadmap_items").insert([
      { organization_id: orgA, client_id: clientRowA, kind: "phase", title: "Aufbau", start_date: "2026-01-01", end_date: "2026-02-01", visible_to_client: true },
      { organization_id: orgA, client_id: clientRowA, kind: "milestone", title: "Intern", start_date: "2026-01-15", end_date: null, visible_to_client: false },
    ])).error).toBeNull();
    expect((await clientA.client.from("roadmap_items").select("title")).data).toEqual([{ title: "Aufbau" }]);
    expect((await clientA2.client.from("roadmap_items").select("title")).data).toEqual([]);
    expect((await ownerB.client.from("roadmap_items").select("title")).data).toEqual([]);
    expect((await clientA.client.from("roadmap_items").insert({ organization_id: orgA, client_id: clientRowA, kind: "goal", title: "x", start_date: "2026-01-01" })).error).not.toBeNull();
    // Coach ohne Zuweisung zu K2
    expect((await coachA.client.from("roadmap_items").insert({ organization_id: orgA, client_id: clientRowA2, kind: "goal", title: "x", start_date: "2026-01-01" })).error).not.toBeNull();
  });
});

describe("Wochenberichte", () => {
  let id: string;
  it("Entwurf ist für Kunden unsichtbar; Freigabe nur mit Daten; Versand benachrichtigt", async () => {
    id = randomUUID();
    expect((await coachA.client.from("client_reports").insert({ id, organization_id: orgA, client_id: clientRowA, title: "W1", sections: ["training"], period_from: "2026-01-01", period_to: "2026-01-07" })).error).toBeNull();
    expect((await clientA.client.from("client_reports").select("id")).data).toEqual([]);
    expect((await coachA.client.from("client_reports").update({ status: "approved" }).eq("id", id)).error?.message).toContain("report_without_data");
    expect((await coachA.client.from("client_reports").update({ status: "sent" }).eq("id", id)).error).not.toBeNull();
    expect((await coachA.client.from("client_reports").update({ data: { ok: 1 }, data_generated_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
    expect((await coachA.client.from("client_reports").update({ status: "approved" }).eq("id", id)).error).toBeNull();
    expect((await coachA.client.from("client_reports").update({ coach_comment: "neu" }).eq("id", id)).error?.message).toContain("report_locked");
    expect((await coachA.client.from("client_reports").update({ status: "sent" }).eq("id", id)).error).toBeNull();
    expect((await clientA.client.from("client_reports").select("id")).data).toEqual([{ id }]);
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", clientA.id).eq("type_key", "client.report_sent");
    expect(n).toHaveLength(1);
  });
  it("Kunde darf nur read_at setzen; fremde Org sieht nichts", async () => {
    expect((await clientA.client.from("client_reports").update({ read_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
    expect((await clientA.client.from("client_reports").update({ coach_comment: "hack" }).eq("id", id)).error).not.toBeNull();
    expect((await ownerB.client.from("client_reports").select("id")).data).toEqual([]);
    expect((await clientA2.client.from("client_reports").select("id")).data).toEqual([]);
  });
  it("Automatische Entwürfe nur über Service-Rolle", async () => {
    expect((await coachA.client.rpc("generate_report_drafts")).error).not.toBeNull();
    expect((await admin().rpc("generate_report_drafts")).error).toBeNull();
  });
});

describe("Befragungen", () => {
  let surveyId: string, reqId: string;
  const questions = [{ key: "rating", kind: "rating", label: "Wie zufrieden?", required: true }];
  it("Team verschickt; nur der Kunde antwortet einmal", async () => {
    surveyId = randomUUID(); reqId = randomUUID();
    expect((await ownerA.client.from("surveys").insert({ id: surveyId, organization_id: orgA, title: "Zufriedenheit", questions })).error).toBeNull();
    expect((await clientA.client.from("surveys").insert({ organization_id: orgA, title: "x", questions })).error).not.toBeNull();
    expect((await ownerA.client.from("survey_requests").insert({ id: reqId, organization_id: orgA, survey_id: surveyId, client_id: clientRowA, questions: [], title: "-" })).error).toBeNull();
    const { data: snap } = await clientA.client.from("survey_requests").select("title, questions").eq("id", reqId).single();
    expect(snap?.title).toBe("Zufriedenheit");
    // Team kann Antworten nicht setzen (Policy filtert die Zeile heraus)
    expect((await ownerA.client.from("survey_requests").update({ answers: { rating: 5 } }).eq("id", reqId).select("id")).data ?? []).toEqual([]);
    expect((await clientA.client.from("survey_requests").update({ answers: { rating: 4 } }).eq("id", reqId)).error).toBeNull();
    expect((await clientA.client.from("survey_requests").update({ answers: { rating: 1 } }).eq("id", reqId)).error?.message).toContain("already_answered");
    expect((await clientA2.client.from("survey_requests").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("survey_requests").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("surveys").select("id")).data).toEqual([]);
  });
  it("Signale: letzte Bewertung und Aktivität im Überblick, nicht für fremde Org", async () => {
    const { data } = await ownerA.client.rpc("client_engagement", { p_org: orgA });
    const row = data?.find((r: { client_id: string }) => r.client_id === clientRowA);
    expect(Number(row?.last_rating)).toBe(4);
    const { data: foreign } = await ownerB.client.rpc("client_engagement", { p_org: orgA });
    expect(foreign ?? []).toEqual([]);
  });
});

describe("Leistungstests", () => {
  let aId: string;
  const tests = [{ key: "pushups", label: "Liegestütze", category: "strength", unit: "reps", higher_is_better: true }];
  it("Ergebnisse nur für bekannte Tests; Kunde sieht nur freigegebene", async () => {
    aId = randomUUID();
    expect((await coachA.client.from("assessments").insert({ id: aId, organization_id: orgA, client_id: clientRowA, title: "T1", tests, performed_on: "2026-01-10" })).error).toBeNull();
    expect((await coachA.client.from("assessment_results").insert({ assessment_id: aId, test_key: "pushups", value: 20, organization_id: orgA, client_id: clientRowA })).error).toBeNull();
    expect((await coachA.client.from("assessment_results").insert({ assessment_id: aId, test_key: "unknown", value: 1, organization_id: orgA, client_id: clientRowA })).error?.message).toContain("unknown_test");
    expect((await clientA.client.from("assessments").select("id")).data).toEqual([]);
    expect((await clientA.client.from("assessment_results").select("value")).data).toEqual([]);
    await coachA.client.from("assessments").update({ visible_to_client: true }).eq("id", aId);
    expect((await clientA.client.from("assessment_results").select("value")).data?.map((r) => Number(r.value))).toEqual([20]);
  });
  it("Kunde, Mitarbeiter ohne Trainingsrecht und fremde Org schreiben nicht", async () => {
    for (const u of [clientA, staffA, ownerB]) {
      expect((await u.client.from("assessment_results").upsert({ assessment_id: aId, test_key: "pushups", value: 99, organization_id: orgA, client_id: clientRowA })).error).not.toBeNull();
    }
    expect((await coachA.client.from("assessments").update({ tests: [] }).eq("id", aId)).error).not.toBeNull();
    expect((await ownerB.client.from("assessments").select("id")).data).toEqual([]);
    expect((await clientA2.client.from("assessments").select("id")).data).toEqual([]);
  });
});

describe("Aktivität", () => {
  it("setzt last_activity_at bei neuen Messwerten", async () => {
    await admin().from("clients").update({ last_activity_at: null }).eq("id", clientRowA2);
    const r = await admin().from("body_measurements").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, metric_key: "weight", measured_on: "2026-01-02", value: 70 });
    expect(r.error).toBeNull();
    const { data } = await admin().from("clients").select("last_activity_at").eq("id", clientRowA2).single();
    expect(data?.last_activity_at).not.toBeNull();
  });
});
