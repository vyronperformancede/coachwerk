import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Gemeinsam: Trainingspartner (nur Selbst-Tracker, nur Trainingsdaten) und Wochen-Liga (nur Spitzname + Punkte). Nur synthetische Daten. */
interface Self { id: string; client: SupabaseClient; org: string; clientRow: string }

async function createSelf(label: string, fullName: string): Promise<Self> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName, account_type: "self" } });
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org } = await client.rpc("create_personal_workspace");
  const clientRow = (await admin().from("clients").select("id").eq("organization_id", org as string).eq("user_id", data.user!.id).single()).data!.id as string;
  return { id: data.user!.id, client, org: org as string, clientRow };
}

async function session(s: { org: string; clientRow: string }, status: "completed" | "in_progress", at: Date) {
  const id = randomUUID();
  await admin().from("workout_sessions").insert({ id, organization_id: s.org, client_id: s.clientRow, title: "Push", status,
    started_at: new Date(at.getTime() - 30 * 60_000).toISOString(), finished_at: status === "completed" ? at.toISOString() : null });
  return id;
}

let a: Self, b: Self, c: Self;
let owner: TestUser, member: TestUser;
let coachOrg: string;

beforeAll(async () => {
  [a, b, c] = await Promise.all([createSelf("tg-a", "Anna Alpha"), createSelf("tg-b", "Ben Beta"), createSelf("tg-c", "Cem Gamma")]);
  [owner, member] = await Promise.all(["tg-owner", "tg-member"].map(createUser));
  coachOrg = (await owner.client.rpc("create_organization", { p_name: "Liga Coach", p_slug: slug("tg") })).data as string;
  await admin().from("clients").insert({ id: randomUUID(), organization_id: coachOrg, first_name: "m", user_id: member.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: coachOrg, user_id: member.id, role: "client" });
});

describe("Trainingspartner", () => {
  it("nur Selbst-Tracker bekommen einen Code; Code gilt einmal", async () => {
    expect((await member.client.rpc("partner_my_code", { p_new: false })).error?.message).toContain("personal_only");
    const code = (await a.client.rpc("partner_my_code", { p_new: false })).data as string;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect((await a.client.rpc("partner_accept", { p_code: code })).error?.message).toContain("own_code");
    expect((await member.client.rpc("partner_accept", { p_code: code })).error?.message).toContain("personal_only");
    expect((await b.client.rpc("partner_accept", { p_code: code.toLowerCase() })).error).toBeNull();
    expect((await c.client.rpc("partner_accept", { p_code: code })).error?.message).toContain("invalid_code");
    expect((await a.client.from("partner_invites").select("code")).data ?? []).toHaveLength(0);
    // Codes anderer sind nicht lesbar
    await b.client.rpc("partner_my_code", { p_new: false });
    expect((await a.client.from("partner_invites").select("code")).data ?? []).toHaveLength(0);
  });

  it("Partner sieht nur Trainingsdaten, Fremde nichts", async () => {
    const sid = await session(b, "in_progress", new Date());
    await admin().from("workout_sets").insert({ id: randomUUID(), session_id: sid, organization_id: b.org, client_id: b.clientRow, exercise_name: "Bankdrücken",
      set_index: 0, weight_kg: 60, reps: 8, completed: true, completed_at: new Date().toISOString() });
    await session(b, "completed", new Date(Date.now() - 86_400_000));
    const ov = (await a.client.rpc("partner_overview")).data as { userId: string; name: string; weekSessions: number; live: { sets: { exercise: string; weight: number }[] } }[];
    expect(ov).toHaveLength(1);
    expect(ov[0].userId).toBe(b.id);
    expect(ov[0].name).toBe("Ben B.");
    expect(ov[0].weekSessions).toBe(1);
    expect(ov[0].live.sets[0]).toMatchObject({ exercise: "Bankdrücken", weight: 60 });
    expect(JSON.stringify(ov)).not.toMatch(/kcal|body|weight_kg|email/);
    expect((await c.client.rpc("partner_overview")).data).toEqual([]);
    expect((await c.client.from("training_partners").select("user_a")).data ?? []).toHaveLength(0);
    // B darf A nicht direkt lesen
    expect((await b.client.from("workout_sessions").select("id").eq("client_id", a.clientRow)).data ?? []).toHaveLength(0);
  });

  it("Anfeuern nur unter Partnern, mit Sperre gegen Spam", async () => {
    expect((await a.client.rpc("partner_cheer", { p_partner: b.id })).data).toBe(true);
    await a.client.rpc("partner_cheer", { p_partner: b.id });
    const n = await admin().from("notifications").select("id").eq("user_id", b.id).eq("type_key", "partner.cheer");
    expect(n.data).toHaveLength(1);
    expect((await c.client.rpc("partner_cheer", { p_partner: b.id })).error).not.toBeNull();
  });

  it("jeder kann die Verbindung beenden, Fremde nicht", async () => {
    const [x, y] = [a.id, b.id].sort();
    await c.client.from("training_partners").delete().eq("user_a", x).eq("user_b", y);
    expect((await a.client.rpc("partner_overview")).data).toHaveLength(1);
    await b.client.from("training_partners").delete().eq("user_a", x).eq("user_b", y);
    expect((await a.client.rpc("partner_overview")).data).toEqual([]);
  });
});

describe("Wochen-Liga", () => {
  it("Spitznamen je Pool eindeutig, Coach-Kunden spielen getrennt", async () => {
    expect((await a.client.rpc("league_join", { p_org: a.org, p_nickname: "Ace" })).error).toBeNull();
    expect((await b.client.rpc("league_join", { p_org: b.org, p_nickname: "ace" })).error?.message).toContain("nickname_taken");
    expect((await b.client.rpc("league_join", { p_org: b.org, p_nickname: "<b>" })).error?.message).toContain("nickname_invalid");
    expect((await b.client.rpc("league_join", { p_org: a.org, p_nickname: "Bee" })).error?.message).toContain("forbidden");
    expect((await b.client.rpc("league_join", { p_org: b.org, p_nickname: "Bee" })).error).toBeNull();
    expect((await member.client.rpc("league_join", { p_org: coachOrg, p_nickname: "Ace" })).error).toBeNull();
  });

  it("Tabelle zeigt nur Spitzname und Punkte der eigenen Gruppe", async () => {
    await session(b, "completed", new Date());
    const board = (await a.client.rpc("league_board")).data as { joined: boolean; rows: { nickname: string; points: number; me: boolean }[] };
    expect(board.joined).toBe(true);
    const names = board.rows.map((r) => r.nickname);
    expect(names).toEqual(expect.arrayContaining(["Ace", "Bee"]));
    expect(board.rows.find((r) => r.nickname === "Bee")!.points).toBeGreaterThanOrEqual(20);
    expect(JSON.stringify(board.rows)).not.toMatch(/user|client|Ben|Anna/);
    const mb = (await member.client.rpc("league_board")).data as { rows: { nickname: string }[]; coachPool: boolean };
    expect(mb.coachPool).toBe(true);
    expect(mb.rows.map((r) => r.nickname)).toEqual(["Ace"]);
    expect((await a.client.from("league_members").select("nickname")).data).toEqual([{ nickname: "Ace" }]);
  });

  it("Wertung nur durch den Systemjob, mit Aufstieg und Benachrichtigung", async () => {
    expect((await a.client.rpc("process_leagues")).error).not.toBeNull();
    const monday = (await admin().rpc("league_board")).data; // ohne Nutzer: kein Fehler, nur „nicht dabei“
    expect(monday).toMatchObject({ joined: false });
    // Vorwoche simulieren: B trainiert letzte Woche, beide waren schon dabei
    await admin().from("league_members").update({ joined_at: new Date(Date.now() - 20 * 86_400_000).toISOString() }).in("user_id", [a.id, b.id]);
    await session(b, "completed", new Date(Date.now() - 7 * 86_400_000));
    const ws = new Date(); ws.setUTCDate(ws.getUTCDate() - ((ws.getUTCDay() + 6) % 7) - 7);
    const prev = ws.toISOString().slice(0, 10);
    await admin().from("league_weeks").delete().eq("week_start", prev);
    await admin().from("league_results").delete().eq("week_start", prev);
    expect((await admin().rpc("process_leagues")).error).toBeNull();
    const res = (await b.client.from("league_results").select("outcome, tier, rank").eq("week_start", prev)).data;
    expect(res?.[0]?.outcome).toBe("up");
    expect((await b.client.from("league_members").select("tier")).data).toEqual([{ tier: 2 }]);
    expect((await admin().from("notifications").select("id").eq("user_id", b.id).eq("type_key", "league.up")).data).toHaveLength(1);
    // A sieht Bs Ergebnis nicht
    expect((await a.client.from("league_results").select("user_id").eq("user_id", b.id)).data ?? []).toHaveLength(0);
    // zweiter Lauf in derselben Woche ändert nichts
    expect((await admin().rpc("process_leagues")).data).toBe(0);
  });

  it("Austreten löscht die Mitgliedschaft", async () => {
    await a.client.rpc("league_leave");
    expect((await a.client.rpc("league_board")).data).toMatchObject({ joined: false });
  });
});
