import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Jahresrückblick: Werte nur aus eigenen Daten des gewählten Jahres, abrufbar nur durch die Person selbst. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

type Row = { metric: string; value: number; label: string | null };
const val = (rows: Row[], m: string) => Number(rows.find((r) => r.metric === m)?.value);

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["yr-owner", "yr-coach", "yr-client", "yr-client2", "yr-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Jahr A", p_slug: slug("yr-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Jahr B", p_slug: slug("yr-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });

  // 2026: 3 Trainings in 3 aufeinanderfolgenden Wochen (je 1 h), 2025: 1 Training (zählt nicht)
  const dates = [Date.UTC(2026, 2, 2, 9), Date.UTC(2026, 2, 9, 9), Date.UTC(2026, 2, 16, 9), Date.UTC(2025, 5, 1, 9)];
  const sessions = dates.map((t) => ({
    id: randomUUID(), organization_id: org, client_id: clientRow, title: "Ganzkörper", status: "completed",
    started_at: new Date(t).toISOString(), finished_at: new Date(t + 3600_000).toISOString(),
  }));
  expect((await admin().from("workout_sessions").insert(sessions)).error).toBeNull();
  const sets = sessions.flatMap((s, i) => [
    { id: randomUUID(), session_id: s.id, organization_id: org, client_id: clientRow, exercise_name: "Kniebeuge", set_index: 0, set_type: "work", weight_kg: 100, reps: 5, completed: true },
    { id: randomUUID(), session_id: s.id, organization_id: org, client_id: clientRow, exercise_name: "Kniebeuge", set_index: 1, set_type: "warmup", weight_kg: 50, reps: 10, completed: true },
    { id: randomUUID(), session_id: s.id, organization_id: org, client_id: clientRow, exercise_name: "Rudern", set_index: 2, set_type: "work", weight_kg: 40, reps: 10, completed: i === 0 },
  ]);
  expect((await admin().from("workout_sets").insert(sets)).error).toBeNull();
  // Training eines anderen Kunden darf nicht mitzählen
  expect((await admin().from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: otherRow, title: "X", status: "completed",
    started_at: new Date(dates[0]).toISOString(), finished_at: new Date(dates[0] + 3600_000).toISOString() })).error).toBeNull();
  expect((await admin().from("activities").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, activity_type: "running", status: "completed",
    performed_on: "2026-04-01", duration_min: 30, distance_km: 5.4 })).error).toBeNull();
});

describe("Jahresrückblick", () => {
  it("Person sieht ihre Jahreswerte, nur aus dem gewählten Jahr und ohne Aufwärmsätze", async () => {
    const { data, error } = await client.client.rpc("year_in_review", { p_client: clientRow, p_year: 2026 });
    expect(error).toBeNull();
    const rows = data as Row[];
    expect(val(rows, "workouts")).toBe(3);
    expect(val(rows, "training_hours")).toBe(3);
    expect(val(rows, "volume_kg")).toBe(3 * 500 + 400);
    expect(val(rows, "week_streak")).toBe(3);
    expect(val(rows, "activities")).toBe(1);
    expect(val(rows, "activity_km")).toBe(5);
    expect(val(rows, "active_days")).toBe(4);
    const top = rows.find((r) => r.metric === "top_exercise")!;
    expect(top.label).toBe("Kniebeuge");
    expect(Number(top.value)).toBe(3);
    const prev = (await client.client.rpc("year_in_review", { p_client: clientRow, p_year: 2025 })).data as Row[];
    expect(val(prev, "workouts")).toBe(1);
  });

  it("Coach, andere Kunden und fremde Organisationen können den Rückblick nicht abrufen", async () => {
    for (const u of [coach, owner, otherClient, foreignOwner]) {
      expect((await u.client.rpc("year_in_review", { p_client: clientRow, p_year: 2026 })).error?.message).toContain("forbidden");
    }
  });

  it("ungültiges Jahr wird abgelehnt", async () => {
    expect((await client.client.rpc("year_in_review", { p_client: clientRow, p_year: 1999 })).error?.message).toContain("invalid_year");
  });
});
