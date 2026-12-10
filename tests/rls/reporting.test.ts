import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Statistiken: Berichte nur mit Recht, nur über sichtbare Kunden, korrekte Kennzahlen (synthetische Daten). */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, assistA: TestUser, clientA: TestUser;
let orgA: string, c1: string, c2: string;
const today = new Date().toISOString().slice(0, 10);
const from = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [ownerA, ownerB, coachA, assistA, clientA] = await Promise.all(["r-ownerA", "r-ownerB", "r-coachA", "r-assistA", "r-clientA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Report A", p_slug: slug("rep-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Report B", p_slug: slug("rep-b") });
  c1 = randomUUID(); c2 = randomUUID();
  await admin().from("clients").insert([
    { id: c1, organization_id: orgA, first_name: "Eins", last_name: "Test", user_id: clientA.id, status: "active", coaching_start: from },
    { id: c2, organization_id: orgA, first_name: "Zwei", last_name: "Test", status: "active" },
  ]);
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: clientA.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: c1, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: assistA.id, role: "assistant_coach" });
  // Training: eine abgeschlossene Einheit mit zwei Arbeitssätzen und einem Aufwärmsatz
  const sid = randomUUID();
  const now = new Date();
  await admin().from("workout_sessions").insert({ id: sid, organization_id: orgA, client_id: c1, title: "Push", status: "completed", started_at: new Date(now.getTime() - 3_600_000).toISOString(), finished_at: now.toISOString(), perceived_exertion: 8 });
  const { data: ex } = await admin().from("exercises").select("id").eq("slug", "bench-press").single();
  const setsIns = await admin().from("workout_sets").insert([
    { id: randomUUID(), session_id: sid, organization_id: orgA, client_id: c1, exercise_id: ex!.id, exercise_name: "Bankdrücken", set_index: 0, set_type: "warmup", weight_kg: 40, reps: 10, completed: true },
    { id: randomUUID(), session_id: sid, organization_id: orgA, client_id: c1, exercise_id: ex!.id, exercise_name: "Bankdrücken", set_index: 1, set_type: "work", weight_kg: 80, reps: 5, completed: true },
    { id: randomUUID(), session_id: sid, organization_id: orgA, client_id: c1, exercise_id: ex!.id, exercise_name: "Bankdrücken", set_index: 2, set_type: "work", weight_kg: 80, reps: 5, completed: true },
  ]);
  if (setsIns.error) throw new Error(setsIns.error.message);
  // Zahlung (bezahlt) für c1 und c2
  for (const [cid, amount] of [[c1, 10000], [c2, 5000]] as const) {
    const pid = randomUUID();
    await admin().from("coaching_payments").insert({ id: pid, organization_id: orgA, client_id: cid, description: "Coaching", amount_cents: amount });
    await admin().from("coaching_payments").update({ status: "paid", paid_at: new Date().toISOString(), method: "bank_transfer" }).eq("id", pid);
  }
});

type Report = { scope: string; clients: Record<string, number | null>; revenue: Record<string, number> | null; training: Record<string, number | null>; staff: unknown[] | null; monthly: { month: string; new: number }[] };

describe("Organisationsbericht", () => {
  it("nur mit reports.view und nur eigene Organisation", async () => {
    for (const u of [assistA, clientA, ownerB]) expect((await u.client.rpc("org_report", { p_org: orgA, p_from: from, p_to: today })).error).not.toBeNull();
    expect((await ownerA.client.rpc("org_report", { p_org: orgA, p_from: today, p_to: from })).error).not.toBeNull();
  });

  it("Inhaber sieht alle Kunden, Umsatz und Teamstatistik", async () => {
    const { data, error } = await ownerA.client.rpc("org_report", { p_org: orgA, p_from: from, p_to: today });
    expect(error).toBeNull();
    const r = data as unknown as Report;
    expect(r.scope).toBe("all");
    expect(r.clients.total).toBe(2);
    expect(r.clients.new).toBe(2);
    expect(r.revenue!.totalCents).toBe(15000);
    expect(r.revenue!.avgPerClientCents).toBe(7500);
    expect(r.training.sessions).toBe(1);
    expect(r.training.participationRate).toBe(50);
    expect(r.staff!.length).toBeGreaterThanOrEqual(3);
    expect(r.monthly.reduce((s, m) => s + m.new, 0)).toBe(2);
  });

  it("Coach sieht nur zugewiesene Kunden, keine Teamstatistik", async () => {
    const r = (await coachA.client.rpc("org_report", { p_org: orgA, p_from: from, p_to: today })).data as unknown as Report;
    expect(r.scope).toBe("assigned");
    expect(r.clients.total).toBe(1);
    expect(r.revenue!.totalCents).toBe(10000);
    expect(r.staff).toBeNull();
  });

  it("Kündigungen über den Statusverlauf", async () => {
    // Statuswechsel rückdatieren, damit die Kunden zu Beginn des Zeitraums aktiv waren
    await admin().from("client_status_events").update({ changed_at: new Date(Date.now() - 40 * 86_400_000).toISOString() }).in("client_id", [c1, c2]);
    await admin().from("clients").update({ status: "cancelled" }).eq("id", c2);
    const r = (await ownerA.client.rpc("org_report", { p_org: orgA, p_from: from, p_to: today })).data as unknown as Report;
    expect(r.clients.cancelled).toBe(1);
    expect(r.clients.activeAtStart).toBe(2);
    expect(r.clients.churnRate).toBe(50);
    expect(r.clients.retentionRate).toBe(50);
    // Statusverlauf: Kunde sieht nichts, Coach nur zugewiesene
    expect((await clientA.client.from("client_status_events").select("id")).data).toEqual([]);
    const seen = (await coachA.client.from("client_status_events").select("client_id")).data ?? [];
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((e) => e.client_id === c1)).toBe(true);
    expect((await ownerA.client.from("client_status_events").insert({ organization_id: orgA, client_id: c1, to_status: "active" })).error).not.toBeNull();
  });
});

describe("Kundenbericht", () => {
  it("Kunde selbst und zugewiesener Coach; sonst gesperrt", async () => {
    for (const u of [clientA, coachA, ownerA]) expect((await u.client.rpc("client_report", { p_client: c1, p_from: from, p_to: today })).error).toBeNull();
    expect((await coachA.client.rpc("client_report", { p_client: c2, p_from: from, p_to: today })).error).not.toBeNull();
    expect((await clientA.client.rpc("client_report", { p_client: c2, p_from: from, p_to: today })).error).not.toBeNull();
    expect((await ownerB.client.rpc("client_report", { p_client: c1, p_from: from, p_to: today })).error).not.toBeNull();
  });

  it("Trainingskennzahlen ohne Aufwärmsätze", async () => {
    const r = (await clientA.client.rpc("client_report", { p_client: c1, p_from: from, p_to: today })).data as unknown as {
      training: { sessions: number; sets: number; reps: number; volumeKg: number; minutes: number; byMuscle: { muscle: string; sets: number }[] };
    };
    expect(r.training.sessions).toBe(1);
    expect(r.training.sets).toBe(2);
    expect(r.training.reps).toBe(10);
    expect(r.training.volumeKg).toBe(800);
    expect(r.training.minutes).toBe(60);
    expect(r.training.byMuscle).toEqual([{ muscle: "chest", sets: 2, volumeKg: 800 }]);
  });
});
