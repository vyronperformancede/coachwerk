import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Runde 4 Coach: Puls und Bewertungs-Anfrage (Einstellungen, Job, Antwort nur per RPC). */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["s3-owner", "s3-coach", "s3-client", "s3-client2", "s3-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "S3 A", p_slug: slug("s3-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "S3 B", p_slug: slug("s3-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active", coaching_start: daysAgo(100) });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Einstellungen", () => {
  it("nur Inhaber/Admin schreibt, Kunde und Fremde nicht", async () => {
    expect((await owner.client.from("coach_feedback_settings").insert({ organization_id: org, review_enabled: true, pulse_enabled: true, pulse_weeks: 8 })).error).toBeNull();
    expect((await coach.client.from("coach_feedback_settings").update({ pulse_weeks: 4 }).eq("organization_id", org).select()).data ?? []).toHaveLength(0);
    expect((await client.client.from("coach_feedback_settings").select("organization_id").eq("organization_id", org)).data ?? []).toHaveLength(0);
    expect((await foreignOwner.client.from("coach_feedback_settings").select("organization_id").eq("organization_id", org)).data ?? []).toHaveLength(0);
    expect((await owner.client.from("coach_feedback_settings").update({ review_milestones: ["bogus"] }).eq("organization_id", org)).error).not.toBeNull();
  });
});

describe("Job, Puls und Bewertungs-Anfrage", () => {
  it("nur die Service-Rolle startet den Job", async () => {
    expect((await owner.client.rpc("process_coach_feedback", { p_limit: 10 })).error).not.toBeNull();
    const r = await admin().rpc("process_coach_feedback", { p_limit: 1000 });
    expect(r.error).toBeNull();
    // zweiter Lauf fragt nicht erneut
    const again = (await admin().rpc("process_coach_feedback", { p_limit: 1000 })).data as { pulses: number };
    expect((await admin().from("client_pulses").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
    expect((await admin().from("review_milestone_log").select("milestone").eq("client_id", clientRow)).data?.map((x) => x.milestone)).toContain("weeks_12");
    expect((await admin().from("client_testimonials").select("status").eq("client_id", clientRow).single()).data?.status).toBe("requested");
    expect(again).toBeTruthy();
  });
  it("Kunde sieht und beantwortet nur seine Frage, einmalig; Coach sieht Antwort", async () => {
    const mine = (await client.client.from("client_pulses").select("id").eq("client_id", clientRow).single()).data!;
    const other = (await admin().from("client_pulses").select("id").eq("client_id", otherRow).single()).data!;
    expect((await client.client.from("client_pulses").select("id").eq("client_id", otherRow)).data ?? []).toHaveLength(0);
    expect((await client.client.rpc("answer_pulse", { p_id: other.id, p_score: 3, p_comment: "" })).error).not.toBeNull();
    expect((await client.client.from("client_pulses").update({ score: 10 }).eq("id", mine.id).select()).data ?? []).toHaveLength(0);
    expect((await client.client.rpc("answer_pulse", { p_id: mine.id, p_score: 11, p_comment: "" })).error).not.toBeNull();
    expect((await client.client.rpc("answer_pulse", { p_id: mine.id, p_score: 5, p_comment: "Mehr Feedback bitte" })).error).toBeNull();
    expect((await client.client.rpc("answer_pulse", { p_id: mine.id, p_score: 9, p_comment: "" })).error).not.toBeNull();
    expect((await coach.client.from("client_pulses").select("score, comment").eq("id", mine.id).single()).data).toEqual({ score: 5, comment: "Mehr Feedback bitte" });
    expect((await foreignOwner.client.from("client_pulses").select("id").eq("id", mine.id)).data ?? []).toHaveLength(0);
    // niedriger Wert → Hinweis an den zuständigen Coach
    expect((await admin().from("notifications").select("type_key").eq("user_id", coach.id).eq("type_key", "pulse.low")).data).toHaveLength(1);
  });
});
