import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";
import type { Database } from "@/lib/supabase/database.types";

type Row = Database["public"]["Functions"]["client_churn_signals"]["Returns"][number];
const signals = async (u: TestUser) => (await u.client.rpc("client_churn_signals", { p_org: org })) as { data: Row[] | null; error: unknown };

/** Abbruch-Radar: Rohsignale nur für Team-Mitglieder, Trainer nur für zugewiesene Kunden. */
let owner: TestUser, coach: TestUser, clientUser: TestUser, stranger: TestUser;
let org: string, lea: string, ole: string;
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const dayAgo = (days: number) => ago(days).slice(0, 10);

beforeAll(async () => {
  [owner, coach, clientUser, stranger] = await Promise.all(["cr-owner", "cr-coach", "cr-client", "cr-stranger"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Radar Org", p_slug: slug("cr") })).data as string;
  await stranger.client.rpc("create_organization", { p_name: "Fremde Org", p_slug: slug("crx") });
  lea = randomUUID(); ole = randomUUID();
  expect((await admin().from("clients").insert([
    { id: lea, organization_id: org, first_name: "Lea", last_name: "Radar", user_id: clientUser.id, status: "active", created_at: ago(90) },
    { id: ole, organization_id: org, first_name: "Ole", last_name: "Radar", status: "active", created_at: ago(90) },
  ])).error).toBeNull();
  await admin().from("organization_members").insert({ organization_id: org, user_id: clientUser.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: ole, member_id: cm.data!.id });

  // Lea: früher 3x pro Woche Training, zuletzt nichts; Check-ins ausgelassen; Stimmung gesunken; Zahlung fehlgeschlagen
  const sessions = [16, 18, 20, 23, 25, 27, 30, 32, 34, 37].map((d) => ({ id: randomUUID(), organization_id: org, client_id: lea, title: "Ganzkörper", status: "completed", started_at: ago(d), finished_at: ago(d) }));
  expect((await admin().from("workout_sessions").insert(sessions)).error).toBeNull();
  const q = [{ id: "q1", type: "text", label: "Wie lief die Woche?" }];
  expect((await admin().from("checkins").insert([
    { organization_id: org, client_id: lea, title: "Wochen-Check-in", questions: q, due_date: dayAgo(3), status: "open" },
    { organization_id: org, client_id: lea, title: "Wochen-Check-in", questions: q, due_date: dayAgo(10), status: "open" },
    { organization_id: org, client_id: lea, title: "Wochen-Check-in", questions: q, due_date: dayAgo(17), status: "submitted" },
  ])).error).toBeNull();
  expect((await admin().from("daily_checks").insert([
    ...[1, 2, 3].map((d) => ({ organization_id: org, client_id: lea, log_date: dayAgo(d), mood: 2, energy: 3 })),
    ...[10, 12, 14].map((d) => ({ organization_id: org, client_id: lea, log_date: dayAgo(d), mood: 4, energy: 5 })),
  ])).error).toBeNull();
  expect((await admin().from("coaching_payments").insert({ organization_id: org, client_id: lea, description: "Coaching Dezember", amount_cents: 9900, status: "failed", due_date: dayAgo(5) })).error).toBeNull();
  await admin().from("clients").update({ last_activity_at: ago(16) }).eq("id", lea);
});

describe("Abbruch-Radar (client_churn_signals)", () => {
  it("Inhaber sieht alle aktiven Kunden mit korrekten Rohsignalen", async () => {
    const { data, error } = await signals(owner);
    expect(error).toBeNull();
    expect(data!.map((r) => r.first_name).sort()).toEqual(["Lea", "Ole"]);
    const r = data!.find((x) => x.client_id === lea)!;
    expect(r).toMatchObject({ has_account: true, checkins_due_28: 3, checkins_missed_28: 2, workouts_14: 0, workouts_prev_28: 10, mood_count_7: 3, payment_issues: 1 });
    expect(Number(r.mood_avg_7)).toBe(2.5);
    expect(Number(r.mood_avg_prev_21)).toBe(4.5);
    expect(data!.find((x) => x.client_id === ole)!.has_account).toBe(false);
  });

  it("Nachricht des Coaches zählt als Kontakt, Systemnachrichten nicht", async () => {
    const conv = (await owner.client.rpc("ensure_direct_conversation", { p_client: lea })).data as string;
    expect((await owner.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: owner.id, kind: "text", body: "Hey Lea, alles okay?" })).error).toBeNull();
    await clientUser.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: clientUser.id, kind: "text", body: "Ja, danke!" });
    const { data } = await signals(owner);
    const at = data!.find((x) => x.client_id === lea)!.last_staff_message_at;
    expect(at).not.toBeNull();
    expect(Date.now() - Date.parse(at!)).toBeLessThan(60_000);
  });

  it("Trainer sieht nur zugewiesene Kunden", async () => {
    const { data } = await signals(coach);
    expect(data!.map((r) => r.client_id)).toEqual([ole]);
  });

  it("Kunden und Fremde sehen nichts", async () => {
    expect((await signals(clientUser)).data).toEqual([]);
    expect((await signals(stranger)).data).toEqual([]);
  });
});
