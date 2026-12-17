import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Vertretung: Ein Teammitglied übernimmt im Zeitraum Chat und Check-ins der Kunden eines Coaches –
 * mit begrenztem Zugriff (keine Notizen, Messwerte, Aufgaben), nur mit Tarif-Funktion "team",
 * Anlegen nur für sich selbst oder mit team.manage; Zugriff endet automatisch.
 */
let owner: TestUser, coachA: TestUser, coachB: TestUser, coachC: TestUser, staff: TestUser, k1: TestUser, k2: TestUser, otherOwner: TestUser;
let org: string, otherOrg: string;
let memberA: string, memberB: string, memberC: string, memberStaff: string;
const client1 = randomUUID(), client2 = randomUUID(), client3 = randomUUID();
const checkin1 = randomUUID();
const NOTICE = { de: "Anna vertritt Max vom 20.12. bis 03.01.", en: "Anna covers for Max from 20 Dec to 3 Jan.", tr: "Anna, 20.12–03.01 arasında Max'in yerine bakıyor." };
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
const create = (u: TestUser, absent: string, sub: string, opts: Partial<{ from: string; to: string; chat: boolean; checkins: boolean; notify: boolean; o: string }> = {}) =>
  u.client.rpc("create_substitution", {
    p_org: opts.o ?? org, p_absent_member: absent, p_substitute_member: sub,
    p_starts_at: opts.from ?? new Date(Date.now() - 60_000).toISOString(), p_ends_at: opts.to ?? inDays(7),
    p_cover_chat: opts.chat ?? true, p_cover_checkins: opts.checkins ?? true, p_notify_clients: opts.notify ?? true,
    p_briefing: "Knie von Eins schonen", p_notice: NOTICE,
  });
const withoutTeam = async () => {
  const sub = (await admin().from("subscriptions").select("status, trial_end, plan_id").eq("organization_id", org).single()).data!;
  const starter = (await admin().from("subscription_plans").select("id").eq("key", "starter").single()).data!;
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: [] });
  expect((await admin().from("subscriptions").update({ status: "active", plan_id: starter.id }).eq("organization_id", org)).error).toBeNull();
  return sub;
};
const restore = async (sub: { status: string; trial_end: string | null; plan_id: string }) => {
  await admin().from("subscriptions").update(sub as never).eq("organization_id", org);
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["team"] });
};
const seesClient = async (u: TestUser, id = client1) => ((await u.client.from("clients").select("id").eq("id", id)).data ?? []).length === 1;
const seesCheckin = async (u: TestUser) => ((await u.client.from("checkins").select("id").eq("id", checkin1)).data ?? []).length === 1;

beforeAll(async () => {
  [owner, coachA, coachB, coachC, staff, k1, k2, otherOwner] = await Promise.all(
    ["sub-owner", "sub-coachA", "sub-coachB", "sub-coachC", "sub-staff", "sub-k1", "sub-k2", "sub-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Vertretung", p_slug: slug("vertretung") })).data as string;
  otherOrg = (await otherOwner.client.rpc("create_organization", { p_name: "Andere", p_slug: slug("andere") })).data as string;
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["team"] });
  const add = async (u: TestUser, role: string) =>
    (await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role }).select("id").single()).data!.id as string;
  memberA = await add(coachA, "coach");
  memberB = await add(coachB, "coach");
  memberC = await add(coachC, "assistant_coach");
  memberStaff = await add(staff, "staff");
  await admin().from("profiles").update({ locale: "en" }).eq("id", k2.id);
  for (const [u, id, n] of [[k1, client1, "Eins"], [k2, client2, "Zwei"]] as const) {
    await admin().from("clients").insert({ id, organization_id: org, first_name: n, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: id, member_id: memberA, is_primary: true });
  }
  // Kunde 3 gehört Coach C (nicht vertreten)
  await admin().from("clients").insert({ id: client3, organization_id: org, first_name: "Drei", status: "active" });
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: client3, member_id: memberC, is_primary: true });
  await admin().from("checkins").insert({ id: checkin1, organization_id: org, client_id: client1, title: "Woche", due_date: "2026-12-15", status: "submitted", submitted_at: new Date().toISOString(),
    questions: [{ key: "q1", kind: "short_text", label: "Wie lief die Woche?", required: false }] });
  await admin().from("checkin_answers").insert({ checkin_id: checkin1, question_key: "q1", organization_id: org, client_id: client1, kind: "short_text", value_text: "Gut" });
  await admin().from("client_notes").insert({ organization_id: org, client_id: client1, author_id: coachA.id, visibility: "internal", body: "intern" });
  await admin().from("body_measurements").insert({ id: randomUUID(), organization_id: org, client_id: client1, metric_key: "weight", measured_on: "2026-12-01", value: 82.5, created_by: coachA.id });
});

describe("Anlegen", () => {
  it("vorher kein Zugriff der Vertretung", async () => {
    expect(await seesClient(coachB)).toBe(false);
    expect(await seesCheckin(coachB)).toBe(false);
    expect((await coachB.client.rpc("client_access_mode", { p_client: client1 })).data).toBeNull();
  });
  it("nur für sich selbst oder mit team.manage; nicht Kunden, fremde Organisationen oder direkt per Tabelle", async () => {
    expect((await create(coachC, memberA, memberB)).error).not.toBeNull();
    expect((await create(k1, memberA, memberB)).error).not.toBeNull();
    expect((await create(otherOwner, memberA, memberB)).error).not.toBeNull();
    expect((await create(otherOwner, memberA, memberB, { o: otherOrg })).error).not.toBeNull();
    expect((await coachA.client.from("coach_substitutions").insert({ organization_id: org, absent_member_id: memberA, substitute_member_id: memberB, starts_at: inDays(0), ends_at: inDays(3) })).error).not.toBeNull();
  });
  it("Vertretung braucht die nötigen Rechte, Zeitraum höchstens 92 Tage, nicht in der Vergangenheit", async () => {
    expect((await create(coachA, memberA, memberStaff)).error?.message).toMatch(/substitute_lacks_permission/);
    expect((await create(coachA, memberA, memberB, { to: inDays(100) })).error?.message).toMatch(/invalid_period/);
    expect((await create(coachA, memberA, memberB, { from: inDays(-10), to: inDays(-1) })).error?.message).toMatch(/invalid_period/);
    expect((await create(coachA, memberA, memberA)).error).not.toBeNull();
  });
  it("ohne Tarif-Funktion team nicht möglich", async () => {
    const sub = await withoutTeam();
    expect((await create(coachA, memberA, memberB)).error?.message).toMatch(/feature_not_in_plan/);
    await restore(sub);
  });
});

let subId: string;
describe("Laufende Vertretung", () => {
  it("Coach legt Vertretung an; Hinweis an Kunden in ihrer Sprache", async () => {
    const r = await create(coachA, memberA, memberB);
    expect(r.error).toBeNull();
    subId = r.data as string;
    const notices = (await admin().from("messages").select("body, conversations!inner(client_id)").eq("organization_id", org).eq("system_key", "substitute")).data ?? [];
    const byClient = Object.fromEntries(notices.map((n) => [(n.conversations as unknown as { client_id: string }).client_id, n.body]));
    expect(byClient[client1]).toBe(NOTICE.de);
    expect(byClient[client2]).toBe(NOTICE.en);
    // Überschneidung für denselben Coach abgelehnt
    expect((await create(owner, memberA, memberC, { from: inDays(1), to: inDays(2) })).error).not.toBeNull();
    // Wer selbst vertreten wird, kann im Zeitraum nicht vertreten
    expect((await create(owner, memberC, memberA)).error?.message).toMatch(/substitute_absent/);
  });
  it("Vertretung sieht Kunde, Check-ins und Chat, kann Feedback geben und schreiben", async () => {
    expect(await seesClient(coachB)).toBe(true);
    expect(await seesClient(coachB, client3)).toBe(false);
    expect((await coachB.client.rpc("client_access_mode", { p_client: client1 })).data).toBe("cover");
    expect((await coachA.client.rpc("client_access_mode", { p_client: client1 })).data).toBe("full");
    expect(await seesCheckin(coachB)).toBe(true);
    expect((await coachB.client.from("checkin_answers").select("value_text").eq("checkin_id", checkin1)).data).toEqual([{ value_text: "Gut" }]);
    expect((await coachB.client.from("checkin_feedback").insert({ organization_id: org, checkin_id: checkin1, client_id: client1, author_id: coachB.id, body: "Stark!" })).error).toBeNull();
    expect((await admin().from("checkins").select("status, reviewed_by").eq("id", checkin1).single()).data).toEqual({ status: "reviewed", reviewed_by: coachB.id });
    const conv = (await coachB.client.rpc("ensure_direct_conversation", { p_client: client1 })).data as string;
    expect(conv).toBeTruthy();
    expect((await coachB.client.from("messages").select("id").eq("conversation_id", conv)).data!.length).toBeGreaterThan(0);
    expect((await coachB.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: coachB.id, body: "Hallo, ich vertrete Max." })).error).toBeNull();
    // Kunde sieht die Vertretung als Teilnehmer
    const members = (await k1.client.from("conversation_members").select("user_id").eq("conversation_id", conv)).data!.map((m) => m.user_id);
    expect(members).toContain(coachB.id);
    const list = (await coachB.client.rpc("substitution_clients", { p_id: subId })).data as { client_id: string }[];
    expect(list.map((c) => c.client_id).sort()).toEqual([client1, client2].sort());
  });
  it("begrenzter Zugriff: keine Notizen, Messwerte, Kundenänderung, keine Kunden anderer Coaches", async () => {
    expect((await coachB.client.from("client_notes").select("id").eq("client_id", client1)).data).toEqual([]);
    expect((await coachB.client.from("body_measurements").select("id").eq("client_id", client1)).data).toEqual([]);
    await coachB.client.from("clients").update({ first_name: "Geändert" }).eq("id", client1);
    expect((await admin().from("clients").select("first_name").eq("id", client1).single()).data!.first_name).toBe("Eins");
    expect((await coachB.client.rpc("ensure_direct_conversation", { p_client: client3 })).error).not.toBeNull();
    // Andere Teammitglieder sehen die Vertretung nicht; Übersicht nur für die Vertretung
    expect((await coachC.client.from("coach_substitutions").select("id").eq("id", subId)).data).toEqual([]);
    expect((await coachC.client.rpc("substitution_clients", { p_id: subId })).error).not.toBeNull();
    expect((await owner.client.from("coach_substitutions").select("id").eq("id", subId)).data!.length).toBe(1);
  });
  it("Übergabe-Notiz nur durch die Vertretung", async () => {
    expect((await coachC.client.rpc("save_substitution_handover", { p_id: subId, p_note: "x" })).error).not.toBeNull();
    expect((await coachB.client.rpc("save_substitution_handover", { p_id: subId, p_note: "Eins: Knie besser" })).error).toBeNull();
    expect((await coachA.client.from("coach_substitutions").select("handover_note").eq("id", subId).single()).data!.handover_note).toBe("Eins: Knie besser");
  });
  it("ohne Tarif-Funktion team endet der Zugriff sofort", async () => {
    const sub = await withoutTeam();
    expect(await seesCheckin(coachB)).toBe(false);
    await restore(sub);
    expect(await seesCheckin(coachB)).toBe(true);
  });
});

describe("Ende", () => {
  it("nur Coach oder Teamverwaltung beendet; danach kein Zugriff, Chat verlassen, Rückblick mit Zahlen", async () => {
    expect((await coachB.client.rpc("end_substitution", { p_id: subId })).error).not.toBeNull();
    expect((await coachA.client.rpc("end_substitution", { p_id: subId })).error).toBeNull();
    expect(await seesClient(coachB)).toBe(false);
    expect(await seesCheckin(coachB)).toBe(false);
    expect((await coachB.client.from("conversations").select("id").eq("client_id", client1)).data).toEqual([]);
    const left = (await admin().from("conversation_members").select("left_at, conversations!inner(client_id)").eq("user_id", coachB.id).eq("conversations.client_id", client1).single()).data!;
    expect(left.left_at).not.toBeNull();
    const summary = (await coachA.client.rpc("substitution_summary", { p_id: subId })).data as { messages_sent: number; checkins_reviewed: number; feedback_given: number }[];
    expect(summary[0]).toEqual({ messages_sent: 1, checkins_reviewed: 1, feedback_given: 1 });
    const notes = (await admin().from("notifications").select("type_key").eq("user_id", coachA.id).eq("type_key", "coach.substitution_ended")).data!;
    expect(notes.length).toBe(1);
  });
  it("geplante Vertretung gibt vor Beginn keinen Zugriff; Stornieren zieht die Vorankündigung zurück", async () => {
    const r = await create(owner, memberA, memberB, { from: inDays(2), to: inDays(5) });
    expect(r.error).toBeNull();
    expect(await seesCheckin(coachB)).toBe(false);
    expect((await owner.client.rpc("end_substitution", { p_id: r.data as string })).error).toBeNull();
    const open = (await admin().from("messages").select("id").eq("organization_id", org).eq("system_key", "substitute").is("deleted_at", null)).data!;
    // nur die beiden Hinweise der ersten (stattgefundenen) Vertretung bleiben
    expect(open.length).toBe(2);
  });
  it("Systemjob nimmt begonnene Vertretungen in die Chats auf und schließt abgelaufene ab (nur Service-Role)", async () => {
    expect((await owner.client.rpc("process_substitutions")).error).not.toBeNull();
    const id = randomUUID();
    await admin().from("coach_substitutions").insert({ id, organization_id: org, absent_member_id: memberC, substitute_member_id: memberB,
      starts_at: new Date(Date.now() - 3_600_000).toISOString(), ends_at: inDays(1), cover_chat: true, cover_checkins: false });
    expect((await admin().rpc("process_substitutions")).error).toBeNull();
    expect((await admin().from("coach_substitutions").select("chats_joined_at").eq("id", id).single()).data!.chats_joined_at).not.toBeNull();
    expect(await seesClient(coachB, client3)).toBe(true);
    expect(await seesCheckin(coachB)).toBe(false);
    await admin().from("coach_substitutions").update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq("id", id);
    expect((await admin().rpc("process_substitutions")).error).toBeNull();
    expect((await admin().from("coach_substitutions").select("closed_at").eq("id", id).single()).data!.closed_at).not.toBeNull();
    expect(await seesClient(coachB, client3)).toBe(false);
  });
});
