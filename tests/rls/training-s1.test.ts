import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient as createSb } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Runde 4 Training: Entlastungswoche, Trainingszeiten (Kalender-Abo), Serien-Joker. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string, habit: string, habitNoStreak: string;
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["s1-owner", "s1-coach", "s1-client", "s1-client2", "s1-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "S1 A", p_slug: slug("s1-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "S1 B", p_slug: slug("s1-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  habit = randomUUID();
  habitNoStreak = randomUUID();
  const base = { organization_id: org, client_id: clientRow, kind: "check", frequency: "daily", weekdays: [], start_date: daysAgo(30) };
  expect((await admin().from("habits").insert([{ ...base, id: habit, title: "Wasser", streaks_enabled: true }, { ...base, id: habitNoStreak, title: "Lesen", streaks_enabled: false }])).error).toBeNull();
});

describe("Entlastungswoche", () => {
  const id = randomUUID();
  it("Kunde legt an, Dauer höchstens 14 Tage", async () => {
    expect((await client.client.from("training_deloads").insert({ id, organization_id: org, client_id: clientRow, status: "active", start_date: today, end_date: today })).error).toBeNull();
    expect((await client.client.from("training_deloads").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, status: "active", start_date: daysAgo(20), end_date: today })).error).not.toBeNull();
  });
  it("Coach liest, schreibt aber nicht; andere sehen nichts", async () => {
    expect((await coach.client.from("training_deloads").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
    expect((await coach.client.from("training_deloads").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, status: "active", start_date: today, end_date: today })).error).not.toBeNull();
    for (const u of [otherClient, foreignOwner]) expect((await u.client.from("training_deloads").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
  });
  it("geschützte Spalten bleiben", async () => {
    await client.client.from("training_deloads").update({ client_id: otherRow, status: "ended" }).eq("id", id);
    expect((await admin().from("training_deloads").select("client_id, status").eq("id", id).single()).data).toEqual({ client_id: clientRow, status: "active" });
  });
});

describe("Trainingszeiten und Kalender-Abo", () => {
  it("Kunde speichert, ungültige Wochentage scheitern, fremde Kunden nicht", async () => {
    expect((await client.client.from("training_schedules").insert({ client_id: clientRow, organization_id: org, weekdays: [0, 3], start_time: "18:30", minutes: 60 })).error).toBeNull();
    expect((await otherClient.client.from("training_schedules").insert({ client_id: otherRow, organization_id: org, weekdays: [7], start_time: "18:30", minutes: 60 })).error).not.toBeNull();
    expect((await otherClient.client.from("training_schedules").update({ minutes: 20 }).eq("client_id", clientRow).select()).data ?? []).toHaveLength(0);
  });
  it("Feed liefert nur Zeiten der eigenen Zugänge, falscher Token nichts", async () => {
    const token = (await client.client.rpc("calendar_feed_create")).data as string;
    const anon = createSb(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const rows = (await anon.rpc("calendar_feed_training", { p_token: token })).data as { clientId: string; weekdays: number[]; time: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ clientId: clientRow, weekdays: [0, 3], time: "18:30" });
    expect((await anon.rpc("calendar_feed_training", { p_token: "0".repeat(64) })).data).toBeNull();
  });
});

describe("Serien-Joker", () => {
  it("nur für Gewohnheiten mit Serie und für die letzten 3 Tage", async () => {
    expect((await client.client.from("streak_jokers").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, habit_id: habitNoStreak, joker_date: daysAgo(1) })).error).not.toBeNull();
    expect((await client.client.from("streak_jokers").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, habit_id: habit, joker_date: daysAgo(6) })).error).not.toBeNull();
  });
  it("höchstens 2 pro Monat", async () => {
    // Zwei Tage im selben Monat wählen (Monatsanfang: heute zählt mit)
    const days = [0, 1, 2, 3].map(daysAgo).filter((d) => d.slice(0, 7) === today.slice(0, 7));
    const ok = [];
    for (const d of days) ok.push((await client.client.from("streak_jokers").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, habit_id: habit, joker_date: d })).error);
    expect(ok.filter((e) => e === null)).toHaveLength(Math.min(2, days.length));
    if (days.length > 2) expect(ok[2]?.message).toContain("joker_limit");
  });
  it("andere Kunden setzen keinen Joker für fremde Gewohnheiten", async () => {
    expect((await otherClient.client.from("streak_jokers").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, habit_id: habit, joker_date: today })).error).not.toBeNull();
    expect((await coach.client.from("streak_jokers").select("id").eq("client_id", clientRow)).data?.length).toBeGreaterThan(0);
  });
});
