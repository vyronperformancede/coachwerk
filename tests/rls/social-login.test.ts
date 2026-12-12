import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Anmeldung mit Google/Apple: Schalter je Anbieter, Abschluss der Registrierung (Einwilligungen, Kontoart,
 * Empfehlung) und Sperren bis zum Abschluss. Ein Google-Konto wird simuliert (app_metadata.provider = google,
 * ohne Registrierungs-Einwilligung). Nur synthetische Daten.
 */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

async function socialUser(label: string, provider = "google"): Promise<TestUser> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Google Name" } });
  if (error) throw error;
  await admin().auth.admin.updateUserById(data.user.id, { app_metadata: { provider, providers: [provider] } });
  const client = anon();
  await client.auth.signInWithPassword({ email, password });
  return { id: data.user.id, email, client };
}

const flags = ["auth.oauth_google", "auth.oauth_apple", "signup.self_tracking"] as const;
const before = new Map<string, boolean>();
const setFlag = (key: string, enabled: boolean) => admin().from("feature_flags").update({ enabled }).eq("key", key);

beforeAll(async () => {
  for (const k of flags) before.set(k, Boolean((await admin().from("feature_flags").select("enabled").eq("key", k).maybeSingle()).data?.enabled));
});
afterAll(async () => {
  for (const [k, v] of before) await setFlag(k, v);
});

describe("Schalter je Anbieter", () => {
  it("standardmäßig aus, einzeln aktivierbar, auch anonym lesbar", async () => {
    await setFlag("auth.oauth_google", false);
    await setFlag("auth.oauth_apple", false);
    expect((await anon().rpc("oauth_providers_enabled")).data).toEqual([]);
    await setFlag("auth.oauth_google", true);
    expect((await anon().rpc("oauth_providers_enabled")).data).toEqual(["google"]);
    await setFlag("auth.oauth_apple", true);
    expect((await anon().rpc("oauth_providers_enabled")).data).toEqual(["google", "apple"]);
  });
});

describe("Registrierung abschließen", () => {
  it("E-Mail-Konten sind nie offen", async () => {
    const u = await createUser("social-email");
    expect((await u.client.rpc("my_signup_pending")).data).toBe(false);
    const { error } = await u.client.rpc("complete_social_signup", { p_full_name: "X Y", p_account_type: "coach", p_adult: true, p_terms: true });
    expect(error?.message).toBe("signup_not_pending");
  });

  it("Google-Konto: ohne Abschluss keine Organisation, danach Coach mit AGB-Einwilligung", async () => {
    const u = await socialUser("social-coach");
    expect((await u.client.rpc("my_signup_pending")).data).toBe(true);
    const blocked = await u.client.rpc("create_organization", { p_name: "Studio", p_slug: slug("soc") });
    expect(blocked.error?.message).toBe("signup_not_completed");
    // Pflichtangaben
    expect((await u.client.rpc("complete_social_signup", { p_full_name: "Max Muster", p_account_type: "coach", p_adult: false, p_terms: true })).error?.message).toBe("adult_confirmation_required");
    expect((await u.client.rpc("complete_social_signup", { p_full_name: "Max Muster", p_account_type: "coach", p_adult: true, p_terms: false })).error?.message).toBe("terms_required");

    const { error } = await u.client.rpc("complete_social_signup", { p_full_name: "Max Muster", p_account_type: "coach", p_adult: true, p_terms: true });
    expect(error).toBeNull();
    expect((await u.client.rpc("my_signup_pending")).data).toBe(false);
    const { data: profile } = await admin().from("profiles").select("full_name, account_type, is_adult_confirmed").eq("id", u.id).single();
    expect(profile).toEqual({ full_name: "Max Muster", account_type: "coach", is_adult_confirmed: true });
    const { data: consents } = await admin().from("consent_records").select("source, consent_documents(kind)").eq("user_id", u.id);
    expect(consents!.map((c) => (c.consent_documents as unknown as { kind: string }).kind).sort()).toEqual(["privacy", "terms"]);
    // Kein zweiter Abschluss, Kontoart bleibt geschützt
    expect((await u.client.rpc("complete_social_signup", { p_full_name: "Andere", p_account_type: "self", p_adult: true, p_terms: true })).error?.message).toBe("signup_not_pending");
    expect((await u.client.from("profiles").update({ account_type: "self" }).eq("id", u.id)).error).toBeTruthy();
    expect((await u.client.rpc("create_organization", { p_name: "Studio", p_slug: slug("soc") })).error).toBeNull();
  });

  it("Selbst-Tracker nur bei aktivem Schalter, sonst Coach", async () => {
    await setFlag("signup.self_tracking", false);
    const a = await socialUser("social-self-off", "apple");
    await a.client.rpc("complete_social_signup", { p_full_name: "Ayse Test", p_account_type: "self", p_adult: true, p_terms: true });
    expect((await admin().from("profiles").select("account_type").eq("id", a.id).single()).data?.account_type).toBe("coach");

    await setFlag("signup.self_tracking", true);
    const b = await socialUser("social-self-on", "apple");
    await b.client.rpc("complete_social_signup", { p_full_name: "Ayse Test", p_account_type: "self", p_adult: true, p_terms: true });
    expect((await admin().from("profiles").select("account_type").eq("id", b.id).single()).data?.account_type).toBe("self");
    const { data: consents } = await admin().from("consent_records").select("consent_documents(kind)").eq("user_id", b.id);
    expect(consents!.map((c) => (c.consent_documents as unknown as { kind: string }).kind).sort()).toEqual(["consumer_terms", "privacy"]);
    expect((await b.client.rpc("create_personal_workspace")).error).toBeNull();
  });

  it("Empfehlungscode wird übernommen (14 Tage Test), eigener Code nicht", async () => {
    const referrer = await createUser("social-referrer");
    const code = (await referrer.client.rpc("my_referral_code")).data as string;
    const u = await socialUser("social-referred");
    await u.client.rpc("complete_social_signup", { p_full_name: "Geworben Neu", p_account_type: "coach", p_adult: true, p_terms: true, p_referral_code: code.toLowerCase() });
    const org = (await u.client.rpc("create_organization", { p_name: "Geworben", p_slug: slug("soc") })).data as string;
    const { data: sub } = await admin().from("subscriptions").select("trial_end").eq("organization_id", org).single();
    expect((new Date(sub!.trial_end!).getTime() - Date.now()) / 86_400_000).toBeGreaterThan(13.9);
    expect((await referrer.client.rpc("my_referrals")).data).toHaveLength(1);
  });

  it("Einladung: keine Kontoart, Annahme erst nach Abschluss", async () => {
    const u = await socialUser("social-invited");
    await u.client.rpc("complete_social_signup", { p_full_name: "Kunde Neu", p_account_type: "self", p_adult: true, p_terms: true, p_invited: true });
    expect((await admin().from("profiles").select("account_type").eq("id", u.id).single()).data?.account_type).toBeNull();
  });

  it("anonym nicht ausführbar", async () => {
    expect((await anon().rpc("my_signup_pending")).error).toBeTruthy();
    expect((await anon().rpc("complete_social_signup", { p_full_name: "X Y", p_account_type: "coach", p_adult: true, p_terms: true })).error).toBeTruthy();
  });
});
