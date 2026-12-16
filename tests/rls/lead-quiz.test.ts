import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Lead-Quiz der Coach-Website: Pflege nur durch Verwalter, öffentlich nur veröffentlicht + CRM-Tarif, Lead mit Einwilligung. */
let owner: TestUser, coach: TestUser, client: TestUser, outsider: TestUser;
let org: string, orgSlug: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;
const answers = { goal: "fat_loss", level: "beginner", days: "3", place: "home", obstacle: "motivation", start: "now" };

beforeAll(async () => {
  [owner, coach, client, outsider] = await Promise.all(["lq-owner", "lq-coach", "lq-client", "lq-out"].map(createUser));
  orgSlug = slug("lq");
  org = (await owner.client.rpc("create_organization", { p_name: "LQ Coaching", p_slug: orgSlug })).data as string;
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: coach.id, role: "coach" },
    { organization_id: org, user_id: client.id, role: "client" },
  ]);
});

const send = (email: string, extra: Record<string, unknown> = {}) => anon().rpc("submit_lead_quiz", {
  p_slug: orgSlug, p_first_name: "Mia", p_last_name: "", p_email: email, p_phone: "0151 123", p_answers: answers,
  p_message: "Bitte abends anrufen", p_privacy_consent: true, ...extra,
});

describe("Lead-Quiz", () => {
  it("nur Verwalter pflegen das Quiz; Kunden und Fremde sehen nichts", async () => {
    expect((await coach.client.from("lead_quizzes").insert({ organization_id: org, enabled: true })).error).not.toBeNull();
    expect((await outsider.client.from("lead_quizzes").insert({ organization_id: org, enabled: true })).error).not.toBeNull();
    expect((await owner.client.from("lead_quizzes").insert({ organization_id: org, enabled: true, headline: "Dein Plan" })).error).toBeNull();
    expect((await coach.client.from("lead_quizzes").select("headline").eq("organization_id", org).single()).data!.headline).toBe("Dein Plan");
    expect((await client.client.from("lead_quizzes").select("organization_id")).data ?? []).toEqual([]);
    expect((await outsider.client.from("lead_quizzes").select("organization_id")).data).toEqual([]);
    expect((await coach.client.from("lead_quizzes").update({ enabled: false }).eq("organization_id", org).select()).data ?? []).toEqual([]);
  });

  it("öffentlich erst bei veröffentlichter Website", async () => {
    expect((await anon().rpc("public_lead_quiz", { p_slug: orgSlug })).data).toBeNull();
    expect((await send("mia@example.com")).error?.message).toContain("not_found");
    await owner.client.from("coach_sites").insert({ organization_id: org, published: true, imprint: "LQ Coaching\nStraße 1" });
    expect((await anon().rpc("public_lead_quiz", { p_slug: orgSlug })).data).toEqual({ headline: "Dein Plan", intro: null });
  });

  it("Absenden verlangt Einwilligung und gültige Antworten, legt bewertbaren Interessenten an und benachrichtigt das Team", async () => {
    expect((await send("mia@example.com", { p_privacy_consent: false })).error?.message).toContain("consent_required");
    expect((await send("mia@example.com", { p_answers: { ...answers, goal: "x" } })).error?.message).toContain("invalid_answers");
    expect((await send("mia@example.com", { p_answers: { goal: "fat_loss" } })).error?.message).toContain("invalid_answers");
    expect((await send("kein-mail")).error?.message).toContain("invalid_email");
    expect((await send("mia@example.com", { p_answers: { ...answers, evil: "<script>" } })).error).toBeNull();
    const { data: leads } = await admin().from("leads").select("id, source, status, answers, privacy_consent_at, phone").eq("organization_id", org);
    expect(leads).toHaveLength(1);
    expect(leads![0]).toMatchObject({ source: "quiz", status: "new", phone: "0151 123" });
    expect(leads![0].answers).toEqual({ quiz_goal: "fat_loss", quiz_level: "beginner", quiz_days: "3", quiz_place: "home", quiz_obstacle: "motivation", quiz_start: "now", message: "Bitte abends anrufen" });
    expect(leads![0].privacy_consent_at).not.toBeNull();
    // Team mit Lead-Recht (Inhaber + Coach) bekommt einen Hinweis, Kunden nicht
    const { data: notes } = await admin().from("notifications").select("user_id, type_key, link").eq("organization_id", org).eq("type_key", "coach.quiz_lead");
    expect(new Set(notes!.map((n) => n.user_id))).toEqual(new Set([owner.id, coach.id]));
    expect(notes![0].link).toBe(`/app/interessenten/${leads![0].id}`);
    // Coach sieht den Interessenten im CRM, Fremde nicht
    expect((await coach.client.from("leads").select("source").eq("id", leads![0].id).single()).data!.source).toBe("quiz");
    expect((await outsider.client.from("leads").select("id").eq("id", leads![0].id)).data).toEqual([]);
  });

  it("begrenzt Anfragen pro E-Mail und schaltet ohne CRM-Tarif oder deaktiviert ab", async () => {
    await send("mia@example.com"); await send("mia@example.com");
    expect((await send("mia@example.com")).error?.message).toContain("rate_limited");
    await owner.client.from("lead_quizzes").update({ enabled: false }).eq("organization_id", org);
    expect((await anon().rpc("public_lead_quiz", { p_slug: orgSlug })).data).toBeNull();
    expect((await send("neu@example.com")).error?.message).toContain("not_found");
    await owner.client.from("lead_quizzes").update({ enabled: true }).eq("organization_id", org);
    await admin().from("subscriptions").update({ plan_id: await planId("starter"), status: "active", trial_end: null }).eq("organization_id", org);
    expect((await anon().rpc("public_lead_quiz", { p_slug: orgSlug })).data).toBeNull();
    expect((await send("neu2@example.com")).error?.message).toContain("not_found");
  });
});
