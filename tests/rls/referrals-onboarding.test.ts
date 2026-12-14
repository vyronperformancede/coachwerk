import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Empfehlungsprogramm (Gratismonat für Werbende, 14 Tage Test für Geworbene), Onboarding-Checkliste
 * und Erinnerungen in der Testphase. Nur synthetische Daten.
 */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

async function signupWithCode(label: string, code: string | null, extra: Record<string, unknown> = {}): Promise<TestUser> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: label, ...(code ? { referral_code: code } : {}), ...extra },
  });
  if (error) throw error;
  const client = anon();
  await client.auth.signInWithPassword({ email, password });
  return { id: data.user.id, email, client };
}

const newOrg = async (u: TestUser, name: string) => (await u.client.rpc("create_organization", { p_name: name, p_slug: slug("ref") })).data as string;
const trialDays = async (org: string) => {
  const { data } = await admin().from("subscriptions").select("trial_end").eq("organization_id", org).single();
  return (new Date(data!.trial_end!).getTime() - Date.now()) / 86_400_000;
};
const stripeId = (p: string) => `${p}_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
/** Bezahltes Stripe-Abo simulieren (wie nach Webhook) */
async function makePaying(org: string, plan = "professional", invoiceAgeDays = 20) {
  const planRow = (await admin().from("subscription_plans").select("id").eq("key", plan).single()).data!;
  await admin().from("subscriptions").update({ plan_id: planRow.id, status: "active", trial_end: null, stripe_subscription_id: stripeId("sub"), interval: "month" }).eq("organization_id", org);
  await admin().from("stripe_customers").upsert({ organization_id: org, stripe_customer_id: stripeId("cus") });
  await admin().from("billing_invoices").insert({
    organization_id: org, stripe_invoice_id: stripeId("in"), status: "paid", amount_due: 4999, amount_paid: 4999,
    created_at: new Date(Date.now() - invoiceAgeDays * 86_400_000).toISOString(),
  });
}

describe("Empfehlungscode", () => {
  it("eigener Code ist stabil, 8 Zeichen, öffentlich nur als Testtage prüfbar", async () => {
    const u = await createUser("ref-code");
    const { data: code, error } = await u.client.rpc("my_referral_code");
    expect(error).toBeNull();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect((await u.client.rpc("my_referral_code")).data).toBe(code);
    expect((await anon().rpc("referral_code_bonus", { p_code: (code as string).toLowerCase() })).data).toBe(14);
    expect((await anon().rpc("referral_code_bonus", { p_code: "ZZZZZZZZ" })).data).toBeNull();
    // anonym kein eigener Code
    expect((await anon().rpc("my_referral_code")).error).toBeTruthy();
  });

  it("Tabellen sind für Nutzer nicht direkt lesbar", async () => {
    const u = await createUser("ref-direct");
    await u.client.rpc("my_referral_code");
    const codes = await u.client.from("platform_referral_codes").select("*");
    expect(codes.data ?? []).toHaveLength(0);
    const refs = await u.client.from("platform_referrals").select("*");
    expect(refs.data ?? []).toHaveLength(0);
  });
});

describe("Registrierung über Empfehlung", () => {
  it("Geworbene testen 14 Tage, Werbende sehen nur Status ohne Namen", async () => {
    const referrer = await createUser("ref-referrer");
    const code = (await referrer.client.rpc("my_referral_code")).data as string;
    const referred = await signupWithCode("ref-referred", code);
    const org = await newOrg(referred, "Geworben");
    expect(await trialDays(org)).toBeGreaterThan(13.9);
    const { data: list } = await referrer.client.rpc("my_referrals");
    expect(list).toHaveLength(1);
    expect(list![0].status).toBe("trial");
    expect(Object.keys(list![0])).not.toContain("referred_user_id");
    // Die geworbene Person sieht die Empfehlung nicht als eigene
    expect((await referred.client.rpc("my_referrals")).data).toHaveLength(0);
  });

  it("unbekannter Code und zweite Organisation verlängern nichts", async () => {
    const u = await signupWithCode("ref-unknown", "ZZZZZZZZ");
    expect((await admin().from("platform_referrals").select("id").eq("referred_user_id", u.id)).data).toHaveLength(0);
    expect(await trialDays(await newOrg(u, "Ohne Code"))).toBeLessThan(7.1);

    const referrer = await createUser("ref-second");
    const referred = await signupWithCode("ref-second-b", (await referrer.client.rpc("my_referral_code")).data as string);
    await newOrg(referred, "Erste");
    expect(await trialDays(await newOrg(referred, "Zweite"))).toBeLessThan(7.1);
  });

  it("bei abgeschaltetem Programm keine Empfehlung", async () => {
    const referrer = await createUser("ref-off");
    const code = (await referrer.client.rpc("my_referral_code")).data as string;
    await admin().from("feature_flags").update({ enabled: false }).eq("key", "referral.program");
    try {
      const u = await signupWithCode("ref-off-b", code);
      expect((await admin().from("platform_referrals").select("id").eq("referred_user_id", u.id)).data).toHaveLength(0);
      expect((await referrer.client.rpc("my_referral_code")).data).toBeNull();
    } finally {
      await admin().from("feature_flags").update({ enabled: true }).eq("key", "referral.program");
    }
  });
});

describe("Gutschrift", () => {
  it("erst nach bezahlter Rechnung + Wartezeit und nur mit eigenem Abo; Abschluss benachrichtigt", async () => {
    const referrer = await createUser("rw-referrer");
    const referrerOrg = await newOrg(referrer, "Werbende");
    const referred = await signupWithCode("rw-referred", (await referrer.client.rpc("my_referral_code")).data as string);
    const referredOrg = await newOrg(referred, "Geworbene");
    const refId = (await admin().from("platform_referrals").select("id").eq("referred_user_id", referred.id).single()).data!.id;
    const due = async () => ((await admin().rpc("referral_due_rewards", { p_limit: 200 })).data ?? []).filter((r: { referral_id: string }) => r.referral_id === refId);

    // Nicht für Nutzer aufrufbar
    expect((await referrer.client.rpc("referral_due_rewards", { p_limit: 5 })).error).toBeTruthy();

    // Rechnung zu frisch: nicht qualifiziert
    await makePaying(referredOrg, "starter", 3);
    expect(await due()).toHaveLength(0);
    expect((await admin().from("platform_referrals").select("status").eq("id", refId).single()).data!.status).toBe("trial");

    // Wartezeit vorbei: qualifiziert, aber werbende Person hat noch kein bezahltes Abo → wartet
    await makePaying(referredOrg, "starter", 20);
    expect(await due()).toHaveLength(0);
    expect((await admin().from("platform_referrals").select("status").eq("id", refId).single()).data!.status).toBe("qualified");
    expect((await referrer.client.rpc("my_referrals")).data![0].status).toBe("qualified");

    // Werbende Person zahlt Professional, geworbene Starter → Gutschrift höchstens Monatsbeitrag Starter
    await makePaying(referrerOrg, "professional", 1);
    const starter = (await admin().from("plan_prices").select("amount_cents, subscription_plans!inner(key)").eq("subscription_plans.key", "starter").eq("interval", "month").eq("is_active", true).single()).data!.amount_cents;
    const rows = await due();
    expect(rows).toHaveLength(1);
    expect(rows[0].reward_org_id).toBe(referrerOrg);
    expect(rows[0].amount_cents).toBe(Math.min(starter, 4999));
    expect(rows[0].referred_stripe_customer_id).toMatch(/^cus_/);

    const { error } = await admin().rpc("complete_referral_reward", { p_id: refId, p_org: referrerOrg, p_cents: 4999, p_currency: "eur", p_txn: "cbtxn_TEST123" });
    expect(error).toBeNull();
    const r = (await referrer.client.rpc("my_referrals")).data![0];
    expect(r.status).toBe("rewarded");
    expect(r.reward_cents).toBe(4999);
    const notes = (await admin().from("notifications").select("type_key, params").eq("user_id", referrer.id).eq("type_key", "referral.rewarded")).data!;
    expect(notes).toHaveLength(1);
    expect(notes[0].params).toEqual({});
    expect(await due()).toHaveLength(0);
  });

  it("gekündigtes Abo der geworbenen Person qualifiziert nicht", async () => {
    const referrer = await createUser("rw-cancel");
    await makePaying(await newOrg(referrer, "Werbend"), "starter", 1);
    const referred = await signupWithCode("rw-cancel-b", (await referrer.client.rpc("my_referral_code")).data as string);
    const org = await newOrg(referred, "Geworben");
    await makePaying(org, "starter", 20);
    await admin().from("subscriptions").update({ cancel_at_period_end: true }).eq("organization_id", org);
    await admin().rpc("referral_due_rewards", { p_limit: 200 });
    expect((await admin().from("platform_referrals").select("status").eq("referred_user_id", referred.id).single()).data!.status).toBe("trial");
  });

  it("Super-Admin-Kennzahlen nur für Plattform-Admins", async () => {
    const u = await createUser("ref-stats");
    expect((await u.client.rpc("admin_referral_stats")).error).toBeTruthy();
  });
});

describe("Onboarding-Checkliste", () => {
  it("Coach-Inhaber: 5 Schritte aus echten Daten; Fremde erhalten keinen Zugriff", async () => {
    const owner = await createUser("onb-owner");
    const org = await newOrg(owner, "Onboarding");
    const { data, error } = await owner.client.rpc("my_onboarding", { p_org: org });
    expect(error).toBeNull();
    const steps = data as { key: string; done: boolean }[];
    expect(steps.map((s) => s.key)).toEqual(["profile", "firstClient", "firstProgram", "checkins", "plan"]);
    expect(steps.every((s) => !s.done)).toBe(true);
    await owner.client.from("clients").insert({ organization_id: org, first_name: "Test", last_name: "Kunde", status: "active" });
    const after = (await owner.client.rpc("my_onboarding", { p_org: org })).data as { key: string; done: boolean }[];
    expect(after.find((s) => s.key === "firstClient")?.done).toBe(true);
    const stranger = await createUser("onb-stranger");
    expect((await stranger.client.rpc("my_onboarding", { p_org: org })).error).toBeTruthy();
  });
});

describe("Erinnerungen in der Testphase", () => {
  it("Tag 3 und Tag 6 je einmal, nicht nach Abschluss eines Abos", async () => {
    const owner = await createUser("tr-owner");
    const org = await newOrg(owner, "Erinnerung");
    const mine = async () => ((await admin().rpc("claim_trial_reminders", { p_limit: 500 })).data ?? []).filter((r: { organization_id: string }) => r.organization_id === org);
    expect(await mine()).toHaveLength(0);

    await admin().from("subscriptions").update({ created_at: new Date(Date.now() - 3.1 * 86_400_000).toISOString(), trial_end: new Date(Date.now() + 3.9 * 86_400_000).toISOString() }).eq("organization_id", org);
    const day3 = await mine();
    expect(day3).toHaveLength(1);
    expect(day3[0]).toMatchObject({ stage: 3, kind: "coach", user_id: owner.id, locale: "de" });
    expect((day3[0].steps as unknown[]).length).toBe(5);
    expect(await mine()).toHaveLength(0);

    await admin().from("subscriptions").update({ trial_end: new Date(Date.now() + 0.9 * 86_400_000).toISOString() }).eq("organization_id", org);
    expect((await mine())[0]?.stage).toBe(6);
    expect(await mine()).toHaveLength(0);

    // Nicht für Nutzer aufrufbar
    expect((await owner.client.rpc("claim_trial_reminders", { p_limit: 5 })).error).toBeTruthy();

    const owner2 = await createUser("tr-paid");
    const org2 = await newOrg(owner2, "Bezahlt");
    await admin().from("subscriptions").update({ created_at: new Date(Date.now() - 3.1 * 86_400_000).toISOString(), stripe_subscription_id: stripeId("sub") }).eq("organization_id", org2);
    expect(((await admin().rpc("claim_trial_reminders", { p_limit: 500 })).data ?? []).filter((r: { organization_id: string }) => r.organization_id === org2)).toHaveLength(0);
  });
});

describe("Coach-Empfehlungen nur für neue Coaches (14.12.2026)", () => {
  let selfFlag = false;
  const setSelf = (enabled: boolean) => admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
  const status = async (referred: string) =>
    (await admin().from("platform_referrals").select("status, ineligible_reason").eq("referred_user_id", referred).single()).data!;
  const run = () => admin().rpc("referral_due_rewards", { p_limit: 200 });
  const coachReferrer = async (label: string) => {
    const u = await createUser(label);
    const org = await newOrg(u, "Coach");
    await makePaying(org, "business", 1);
    return { u, org, code: (await u.client.rpc("my_referral_code")).data as string };
  };

  it("Selbst-Tracker über den Coach-Link bringt keinen Gratismonat; Coach sieht den Grund", async () => {
    selfFlag = (await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled ?? false;
    await setSelf(true);
    try {
      const { u, code } = await coachReferrer("co-self");
      expect((await u.client.rpc("my_referral_audience")).data).toBe("coach");
      const referred = await signupWithCode("co-self-b", code, { account_type: "self" });
      const org = (await referred.client.rpc("create_personal_workspace")).data as string;
      expect(await trialDays(org)).toBeGreaterThan(13.9); // längerer Test bleibt
      await makePaying(org, "consumer_basic", 20);
      await run();
      expect(await status(referred.id)).toEqual({ status: "ineligible", ineligible_reason: "not_coach" });
      const mine = (await u.client.rpc("my_referrals")).data!;
      expect(mine[0]).toMatchObject({ status: "ineligible", ineligible_reason: "not_coach" });

    } finally {
      await setSelf(selfFlag);
    }
  });

  it("neuer Coach mit Coach-Abo zählt", async () => {
    const { code } = await coachReferrer("co-ok");
    const referred = await signupWithCode("co-ok-b", code);
    await makePaying(await newOrg(referred, "Neuer Coach"), "professional", 20);
    await run();
    expect(await status(referred.id)).toEqual({ status: "qualified", ineligible_reason: null });
  });

  it("eigene Klienten zählen nicht, auch wenn sie eine Coach-Organisation anlegen", async () => {
    const { u, org, code } = await coachReferrer("co-client");
    const referred = await signupWithCode("co-client-b", code);
    await admin().from("clients").insert({ organization_id: org, first_name: "Eigener", last_name: "Klient", status: "active", user_id: referred.id });
    await makePaying(await newOrg(referred, "Klient als Coach"), "starter", 20);
    await run();
    expect(await status(referred.id)).toEqual({ status: "ineligible", ineligible_reason: "own_client" });
    expect((await u.client.rpc("my_referrals")).data![0].status).toBe("ineligible");
  });

  it("gemeinsame Organisation zählt nicht", async () => {
    const { org, code } = await coachReferrer("co-team");
    const referred = await signupWithCode("co-team-b", code);
    await admin().from("organization_members").insert({ organization_id: org, user_id: referred.id, role: "coach" });
    await makePaying(await newOrg(referred, "Teamkollege"), "starter", 20);
    await run();
    expect((await status(referred.id)).ineligible_reason).toBe("same_org");
  });

  it("gleiche E-Mail mit +Zusatz zählt nicht", async () => {
    const referrer = await createUser("co-alias");
    await makePaying(await newOrg(referrer, "Werbend"), "business", 1);
    const code = (await referrer.client.rpc("my_referral_code")).data as string;
    const [local, domain] = referrer.email.split("@");
    const password = `T3st!${randomUUID()}`;
    const { data } = await admin().auth.admin.createUser({ email: `${local.toUpperCase()}+zweit@${domain}`, password, email_confirm: true, user_metadata: { full_name: "Alias", referral_code: code } });
    const c = anon();
    await c.auth.signInWithPassword({ email: `${local}+zweit@${domain}`, password });
    const org = (await c.rpc("create_organization", { p_name: "Alias", p_slug: slug("ref") })).data as string;
    await makePaying(org, "starter", 20);
    await run();
    expect((await status(data.user!.id)).ineligible_reason).toBe("same_person");
  });

  it("Ausschluss durch den Systemjob nur mit Service-Role; Gutgeschriebenes bleibt", async () => {
    const { u, code } = await coachReferrer("co-pay");
    const referred = await signupWithCode("co-pay-b", code);
    await makePaying(await newOrg(referred, "Gleiche Karte"), "starter", 20);
    await run();
    const id = (await admin().from("platform_referrals").select("id").eq("referred_user_id", referred.id).single()).data!.id;
    expect((await u.client.rpc("mark_referral_ineligible", { p_id: id, p_reason: "same_payment" })).error).toBeTruthy();
    expect((await admin().rpc("mark_referral_ineligible", { p_id: id, p_reason: "same_payment" })).error).toBeNull();
    expect(await status(referred.id)).toEqual({ status: "ineligible", ineligible_reason: "same_payment" });

    // bereits gutgeschriebene Empfehlung wird nicht nachträglich ausgeschlossen
    const r2 = await signupWithCode("co-pay-c", code);
    await makePaying(await newOrg(r2, "Bezahlt"), "starter", 20);
    await run();
    const id2 = (await admin().from("platform_referrals").select("id").eq("referred_user_id", r2.id).single()).data!.id;
    const org = (await admin().from("organization_members").select("organization_id").eq("user_id", u.id).eq("role", "owner").single()).data!.organization_id;
    await admin().rpc("complete_referral_reward", { p_id: id2, p_org: org, p_cents: 1999, p_currency: "eur", p_txn: "cbtxn_TEST999" });
    await admin().rpc("mark_referral_ineligible", { p_id: id2, p_reason: "same_payment" });
    expect((await status(r2.id)).status).toBe("rewarded");
  });
});
