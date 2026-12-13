import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Automatisierungen, Job-Queue, Benachrichtigungen, E-Mail-Ausgang (synthetische Daten). */
let owner: TestUser, coach: TestUser, assist: TestUser, clientUser: TestUser, outsider: TestUser, lateClient: TestUser;
let org: string, otherOrg: string, clientId: string;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const QUESTIONS = [{ id: "q1", type: "text", label: "Wie lief die Woche?", required: false }];

async function auto(trigger: string) {
  return (await admin().from("automations").select("id, enabled, actions").eq("organization_id", org).eq("trigger", trigger).eq("is_system", true).single()).data!;
}
async function run() {
  await admin().rpc("enqueue_automation_runs");
  return (await admin().rpc("process_automation_runs", { p_limit: 500 })).data as { done: number; failed: number; deferred: number };
}

beforeAll(async () => {
  [owner, coach, assist, clientUser, outsider, lateClient] = await Promise.all(["au-owner", "au-coach", "au-assist", "au-client", "au-out", "au-late"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Auto Org", p_slug: slug("au") })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "Andere", p_slug: slug("au2") })).data as string;
  // Ruhezeiten für deterministische Tests aus
  await admin().from("automation_settings").update({ quiet_hours_enabled: false }).eq("organization_id", org);
  clientId = randomUUID();
  await admin().from("clients").insert({ id: clientId, organization_id: org, first_name: "Kim", last_name: "Test", user_id: clientUser.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: clientUser.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientId, member_id: cm.data!.id, is_primary: true });
  await admin().from("organization_members").insert({ organization_id: org, user_id: assist.id, role: "assistant_coach" });
});

describe("Regeln", () => {
  it("Vorlagen werden angelegt und sind nur mit Recht sichtbar", async () => {
    const list = await owner.client.from("automations").select("trigger").eq("organization_id", org);
    expect(list.data!.length).toBe(13);
    expect((await coach.client.from("automations").select("id").eq("organization_id", org)).data!.length).toBe(13);
    for (const u of [assist, clientUser, outsider]) expect((await u.client.from("automations").select("id").eq("organization_id", org)).data).toEqual([]);
    expect((await owner.client.from("automation_settings").select("quiet_start").eq("organization_id", org)).data).toHaveLength(1);
  });

  it("Bearbeiten mit Validierung, Vorlagen nicht löschbar, Auslöser fest", async () => {
    const a = await auto("checkin_overdue");
    expect((await owner.client.from("automations").update({ config: { days: 2 } }).eq("id", a.id)).error).toBeNull();
    expect((await owner.client.from("automations").update({ config: { days: 9999 } }).eq("id", a.id)).error).not.toBeNull();
    expect((await owner.client.from("automations").update({ actions: [{ type: "shell" }] }).eq("id", a.id)).error).not.toBeNull();
    expect((await owner.client.from("automations").update({ actions: [{ type: "message_client", template: "" }] }).eq("id", a.id)).error).not.toBeNull();
    expect((await owner.client.from("automations").update({ trigger: "checkin_due" }).eq("id", a.id)).error).not.toBeNull();
    await owner.client.from("automations").delete().eq("id", a.id);
    expect((await admin().from("automations").select("id").eq("id", a.id)).data).toHaveLength(1);
    expect((await assist.client.from("automations").update({ enabled: false }).eq("id", a.id).select("id")).data ?? []).toEqual([]);
    await owner.client.from("automations").update({ config: { days: 1 } }).eq("id", a.id);
  });

  it("eigene Automatisierungen nur mit Tariffunktion", async () => {
    const r = await owner.client.from("automations").insert({ organization_id: org, trigger: "plan_assigned", name: "Aufgabe bei neuem Plan", enabled: true, is_system: true,
      actions: [{ type: "create_task", title: "Plan mit {vorname} besprechen", dueDays: 2 }] });
    expect(r.error).toBeNull();
    const row = (await admin().from("automations").select("is_system, created_by").eq("organization_id", org).eq("name", "Aufgabe bei neuem Plan").single()).data;
    expect(row).toEqual({ is_system: false, created_by: owner.id });
    expect((await outsider.client.from("automations").insert({ organization_id: org, trigger: "plan_assigned", name: "x", actions: [{ type: "notify_coach" }] })).error).not.toBeNull();
  });
});

describe("Queue und Ausführung", () => {
  it("fälliger Check-in → Kundenbenachrichtigung, ohne Duplikate", async () => {
    const id = randomUUID();
    await admin().from("checkins").insert({ id, organization_id: org, client_id: clientId, title: "Wochen-Check-in", questions: QUESTIONS, due_date: today() });
    const r = await run();
    expect(r.failed).toBe(0);
    const n = await clientUser.client.from("notifications").select("type_key, link, params, read_at");
    expect(n.data).toEqual([expect.objectContaining({ type_key: "client.checkin_due", link: "/kunde/check-ins", read_at: null })]);
    expect(n.data![0].params).not.toHaveProperty("name");
    await run();
    expect((await clientUser.client.from("notifications").select("id")).data).toHaveLength(1);
    expect((await admin().from("automation_runs").select("id").eq("subject_id", id).eq("trigger", "checkin_due")).data).toHaveLength(1);
  });

  it("überfälliger Check-in → zugewiesener Coach, nicht andere", async () => {
    const id = randomUUID();
    const d = new Date(Date.now() - 3 * 86400_000).toISOString().slice(0, 10);
    await admin().from("checkins").insert({ id, organization_id: org, client_id: clientId, title: "Alt", questions: QUESTIONS, due_date: d });
    await run();
    const n = await coach.client.from("notifications").select("type_key, params, link").eq("type_key", "coach.checkin_overdue");
    expect(n.data).toEqual([{ type_key: "coach.checkin_overdue", params: { name: "Kim Test", date: d }, link: `/app/check-ins/${id}` }]);
    expect((await owner.client.from("notifications").select("id").eq("type_key", "coach.checkin_overdue")).data).toEqual([]);
    expect((await assist.client.from("notifications").select("id")).data).toEqual([]);
  });

  it("Registrierung → Willkommensnachricht im Chat; eigene Regel erzeugt Aufgabe", async () => {
    const a = await auto("client_joined");
    await owner.client.from("automations").update({ enabled: true }).eq("id", a.id);
    const late = randomUUID();
    await admin().from("clients").insert({ id: late, organization_id: org, first_name: "Lea", last_name: "Neu", status: "invited" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: lateClient.id, role: "client" });
    // Unveränderter Standardtext geht in der Sprache der Kundin raus (hier Englisch)
    await admin().from("profiles").update({ locale: "en" }).eq("id", lateClient.id);
    await admin().from("clients").update({ user_id: lateClient.id }).eq("id", late);
    await run();
    const msgs = await lateClient.client.from("messages").select("kind, body, system_key");
    expect(msgs.data).toEqual([{ kind: "system", system_key: "automation", body: expect.stringContaining("Hi Lea, great to have you on board! Your coaching team at Auto Org") }]);
    // Neuer Plan → eigene Automatisierung erstellt Aufgabe für den Coach
    const prog = randomUUID();
    await admin().from("workout_programs").insert({ id: prog, organization_id: org, name: "Plan A" });
    await admin().from("program_assignments").insert({ organization_id: org, program_id: prog, client_id: clientId, start_date: today() });
    await run();
    const tasks = await coach.client.from("tasks").select("title, assignee_user_id, source_type").eq("source_type", "automation");
    expect(tasks.data).toEqual([{ title: "Plan mit Kim besprechen", assignee_user_id: coach.id, source_type: "automation" }]);
    expect((await clientUser.client.from("notifications").select("type_key").eq("type_key", "client.plan_assigned")).data).toHaveLength(1);
  });

  it("erledigter Gegenstand wird übersprungen; Ruhezeiten verschieben kundenseitige Aktionen", async () => {
    const id = randomUUID();
    await admin().from("checkins").insert({ id, organization_id: org, client_id: clientId, title: "Erledigt", questions: QUESTIONS, due_date: today() });
    await admin().rpc("enqueue_automation_runs");
    await admin().from("checkins").update({ status: "submitted" }).eq("id", id);
    await admin().rpc("process_automation_runs", { p_limit: 500 });
    expect((await admin().from("automation_runs").select("status").eq("subject_id", id).single()).data!.status).toBe("skipped");

    const nowBerlin = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour12: false }).slice(0, 5);
    const h = Number(nowBerlin.slice(0, 2));
    const pad = (x: number) => String((x + 24) % 24).padStart(2, "0") + ":00";
    await admin().from("automation_settings").update({ quiet_hours_enabled: true, quiet_start: pad(h - 1), quiet_end: pad(h + 2) }).eq("organization_id", org);
    const id2 = randomUUID();
    await admin().from("checkins").insert({ id: id2, organization_id: org, client_id: clientId, title: "Nachts", questions: QUESTIONS, due_date: today() });
    const r = await run();
    expect(r.deferred).toBeGreaterThanOrEqual(1);
    const queued = (await admin().from("automation_runs").select("status, scheduled_for").eq("subject_id", id2).single()).data!;
    expect(queued.status).toBe("pending");
    expect(new Date(queued.scheduled_for).getTime()).toBeGreaterThan(Date.now());
    await admin().from("automation_settings").update({ quiet_hours_enabled: false }).eq("organization_id", org);
  });

  it("E-Mail-Aktion landet im Ausgang mit generischem Betreff", async () => {
    const a = await auto("appointment_upcoming");
    await owner.client.from("automations").update({ actions: [{ type: "email_client", template: "Hallo {vorname}, dein Termin ist am {datum}." }] }).eq("id", a.id);
    const start = new Date(Date.now() + 3 * 3600_000);
    await admin().from("appointments").insert({ organization_id: org, title: "Call", host_user_id: coach.id, client_id: clientId, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 1800_000).toISOString() });
    await run();
    const out = (await owner.client.from("email_outbox").select("subject_key, body, status").eq("organization_id", org)).data!;
    expect(out).toEqual([{ subject_key: "emails.automation.subject", body: expect.stringMatching(/^Hallo Kim, dein Termin ist am \d{4}-\d{2}-\d{2} \d{2}:\d{2}\.$/), status: "pending" }]);
    expect((await clientUser.client.from("email_outbox").select("id")).data).toEqual([]);
    const claimed = (await admin().rpc("claim_email_outbox", { p_limit: 10 })).data as { id: string; email: string }[];
    expect(claimed.find((c) => c.email === clientUser.email)).toBeTruthy();
    for (const c of claimed) await admin().rpc("complete_email", { p_id: c.id, p_ok: true });
    expect((await owner.client.from("email_outbox").select("status").eq("organization_id", org)).data).toEqual([{ status: "sent" }]);
  });
});

describe("Einladungs-E-Mails an Adressen ohne Konto", () => {
  it("nur der Systemprozess reiht ein; Empfänger Pflicht; Link nach Versand entfernt", async () => {
    const email = `neu-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
    const row = { organization_id: org, to_email: email, locale: "en", subject_key: "emails.invitation.subject", subject_params: { organization: "X" }, body: "Link: https://example.invalid/einladung/geheim" };
    expect((await owner.client.from("email_outbox").insert(row)).error).not.toBeNull();
    expect((await admin().from("email_outbox").insert({ ...row, to_email: null })).error).not.toBeNull();
    expect((await admin().from("email_outbox").insert({ ...row, to_email: "kein-email" })).error).not.toBeNull();
    const id = randomUUID();
    expect((await admin().from("email_outbox").insert({ ...row, id })).error).toBeNull();
    const claimed = (await admin().rpc("claim_email_outbox", { p_limit: 50 })).data as { id: string; email: string; locale: string }[];
    expect(claimed.find((c) => c.id === id)).toMatchObject({ email, locale: "en" });
    for (const c of claimed) await admin().rpc("complete_email", { p_id: c.id, p_ok: true });
    const after = (await admin().from("email_outbox").select("status, body").eq("id", id).single()).data!;
    expect(after).toEqual({ status: "sent", body: "-" });
  });
});

describe("Benachrichtigungen und Systemfunktionen", () => {
  it("nur eigene lesen, nur Lesestatus änderbar, alle als gelesen", async () => {
    const mine = (await clientUser.client.from("notifications").select("id")).data!;
    expect(mine.length).toBeGreaterThan(0);
    expect((await coach.client.from("notifications").select("id").in("id", mine.map((m) => m.id))).data).toEqual([]);
    expect((await clientUser.client.from("notifications").update({ type_key: "client.hacked" }).eq("id", mine[0].id)).error).not.toBeNull();
    expect((await clientUser.client.from("notifications").insert({ user_id: clientUser.id, category: "system", type_key: "x.y" })).error).not.toBeNull();
    await clientUser.client.rpc("mark_all_notifications_read");
    expect((await clientUser.client.from("notifications").select("id").is("read_at", null)).data).toEqual([]);
  });

  it("Queue-Funktionen nur für Systemjobs", async () => {
    for (const fn of ["enqueue_automation_runs", "process_automation_runs", "claim_email_outbox"] as const) {
      expect((await owner.client.rpc(fn)).error).not.toBeNull();
    }
    expect((await owner.client.from("automation_runs").insert({ organization_id: org, automation_id: randomUUID(), trigger: "checkin_due", dedupe_key: "x" })).error).not.toBeNull();
    expect((await outsider.client.from("automation_runs").select("id").eq("organization_id", org)).data).toEqual([]);
    expect(otherOrg).toBeTruthy();
  });
});
