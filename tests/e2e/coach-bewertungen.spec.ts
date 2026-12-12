import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { account, login, service, type Account } from "./fixtures";
import { createE2EUser } from "./admin-setup";

/**
 * Coach-Bewertungen im Marktplatz: Nutzer bewertet nach der Betreuung, Super-Admin gibt frei,
 * Coach antwortet, andere Nutzer sehen die Bewertung samt Echtheitshinweis im Steckbrief.
 * Synthetische Daten. Mit SHOT_DIR werden Screenshots gespeichert.
 */
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};
const env = (name: string) => process.env[name]
  ?? readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith(`${name}=`))?.slice(name.length + 1).trim() ?? "";
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();

async function selfTracker(label: string, fullName: string) {
  const u = await account(label, fullName);
  await service().from("profiles").update({ account_type: "self" }).eq("id", u.id);
  const { data: org, error } = await u.client.rpc("create_personal_workspace");
  if (error) throw error;
  const { data: plan } = await service().from("subscription_plans").select("id").eq("key", "consumer_premium").single();
  await service().from("subscriptions").update({ plan_id: plan!.id, status: "active", trial_end: null }).eq("organization_id", org as string);
  const { data: p } = await service().from("profiles").select("public_code").eq("id", u.id).single();
  return { ...u, org: org as string, code: p!.public_code as string };
}

/** Anfrage → Termin → beidseitige Zustimmung → Übernahme, Übernahme liegt 30 Tage zurück. */
async function coached(user: Account, coach: Account, org: string, code: string) {
  const { data: id, error } = await user.client.rpc("request_coach", { p_org: org, p_message: "Ich möchte Kraft aufbauen.", p_consent: true });
  if (error) throw error;
  await coach.client.rpc("propose_request_slot", { p_request: id, p_starts: inHours(30), p_minutes: 30, p_meeting_url: "https://meet.example.org/kennenlernen", p_note: "" });
  await user.client.rpc("respond_request_slot", { p_request: id, p_accept: true });
  const { data: req } = await service().from("coach_requests").select("appointment_id").eq("id", id).single();
  await service().from("appointments").update({ starts_at: inHours(-2), ends_at: inHours(-1.5) }).eq("id", req!.appointment_id);
  await user.client.rpc("agree_coach_request", { p_request: id });
  await coach.client.rpc("agree_coach_request", { p_request: id });
  const { error: lErr } = await coach.client.rpc("link_coach_request", { p_request: id, p_code: code });
  if (lErr) throw lErr;
  await service().from("coach_requests").update({ linked_at: daysAgo(30) }).eq("id", id);
  return id as string;
}

test("Bewertung: abgeben, prüfen, antworten, im Steckbrief anzeigen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(240_000);
  const s = service();
  const flag = (await s.from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled ?? false;
  const min = (await s.from("system_settings").select("value").eq("key", "marketplace.min_listings").maybeSingle()).data?.value ?? { count: 5 };
  await s.from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: true });
  await s.from("system_settings").upsert({ key: "marketplace.min_listings", value: { count: 1 } });
  try {
    const sa = await createE2EUser("review-admin", { superAdmin: true });
    const coach = await account("review-coach", "Lena Berger");
    const { data: org } = await coach.client.rpc("create_organization", { p_name: "Lena Berger Coaching", p_slug: `lena-${randomUUID().slice(0, 6)}` });
    await s.from("organizations").update({ onboarding_completed_at: new Date().toISOString(), city: "Köln" }).eq("id", org);
    const photo = `${org}/listing-${randomUUID()}.webp`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2a2a"/><stop offset="1" stop-color="#8a6d2f"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><text x="200" y="235" font-size="120" text-anchor="middle" fill="#e8d6a3" font-family="sans-serif">LB</text></svg>`;
    await s.storage.from("site-assets").upload(photo, await sharp(Buffer.from(svg)).webp().toBuffer(), { contentType: "image/webp" });
    await coach.client.from("coach_listings").insert({
      organization_id: org, headline: "Kraft und Muskelaufbau für Berufstätige", bio: "Ich begleite dich mit klaren Plänen und wöchentlichen Check-ins.",
      focus_areas: ["Kraftaufbau", "Ernährung"], languages: ["Deutsch", "Englisch"], formats: ["online"], open_slots: 3, photo_path: photo, published: true,
    });
    const { data: listing } = await s.from("coach_listings").select("review_status").eq("organization_id", org).single();
    expect(listing!.review_status).toBe("pending");
    // Steckbrief-Freigabe für den Seed über die Admin-RPC (Sitzung mit 2FA)
    const saClient = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
    await saClient.auth.signInWithPassword({ email: sa.email, password: sa.password });
    const { data: factors } = await saClient.auth.mfa.listFactors();
    await saClient.auth.mfa.challengeAndVerify({ factorId: factors!.totp[0].id, code: sa.totp() });
    const { error: rErr } = await saClient.rpc("admin_review_listing", { p_org: org, p_approve: true, p_note: "" });
    if (rErr) throw rErr;

    // Frühere Kundin mit bereits freigegebener Bewertung (Seed über die RPCs)
    const jonas = await selfTracker("review-jonas", "Jonas Keller");
    const jReq = await coached(jonas, coach, org as string, jonas.code);
    const { data: jRev } = await jonas.client.rpc("submit_coach_review", { p_request: jReq, p_rating: 5, p_body: "Sehr strukturiert, schnelle Antworten und ein Plan, der in meinen Alltag passt. Nach 8 Wochen 15 kg mehr beim Kreuzheben.", p_show_name: true });
    // Super-Admin-Freigabe ohne UI für den Seed: direkt über die Datenbank
    await s.from("coach_reviews").update({ status: "approved", published_at: daysAgo(3), moderated_at: daysAgo(3) }).eq("id", jRev);

    // 1) Nutzerin bewertet nach Ende der Betreuung
    const erika = await selfTracker("review-erika", "Erika Mustermann");
    const eReq = await coached(erika, coach, org as string, erika.code);
    await erika.client.rpc("end_coaching", { p_request: eReq, p_reason: "Ziel erreicht" });
    await login(page, erika.email, erika.password);
    await page.goto("/kunde/coach-finden/anfrage");
    const box = page.getByTestId("my-review");
    await expect(page.getByRole("heading", { name: "Deinen Coach bewerten" })).toBeVisible();
    await expect(box.getByText("Mit Namen veröffentlichen als „Erika M.“", { exact: false })).toBeVisible();
    await box.locator('label[for="rating-4"]').click();
    await box.getByLabel("Dein Erfahrungsbericht").fill("Gute Betreuung und motivierende Check-ins. Die Ernährungstipps hätten etwas konkreter sein dürfen.");
    await box.getByRole("button", { name: "Bewertung einreichen" }).click();
    await expect(box.getByText("Danke! Deine Bewertung wird geprüft.")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("my-review").getByText("In Prüfung – noch nicht sichtbar")).toBeVisible();
    await page.getByTestId("my-review").getByText("So stellen wir sicher, dass Bewertungen echt sind").click();
    await shot(page, "1-nutzer-bewertung-abgegeben");
    await page.context().clearCookies();

    // 2) Super-Admin gibt frei
    await page.goto("/login");
    await page.getByLabel("E-Mail-Adresse").fill(sa.email);
    await page.getByLabel("Passwort").fill(sa.password);
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    await page.getByLabel("Bestätigungscode").fill(sa.totp());
    await page.getByRole("button", { name: "Bestätigen" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/bewertungen");
    const card = page.getByTestId("review-moderation").filter({ hasText: "Ernährungstipps" });
    await expect(card).toBeVisible();
    await shot(page, "2-admin-pruefung");
    await card.getByRole("button", { name: "Speichern" }).click();
    await expect(card).toHaveCount(0);
    await page.context().clearCookies();

    // 3) Coach sieht die Bewertung und antwortet
    await login(page, coach.email, coach.password);
    await page.goto("/app/steckbrief");
    const own = page.getByTestId("coach-own-reviews");
    await expect(own.getByTestId("review")).toHaveCount(2);
    const item = own.getByTestId("review").filter({ hasText: "Ernährungstipps" });
    await item.getByText("Öffentlich antworten").click();
    await item.getByLabel("Deine Antwort (für alle sichtbar)").fill("Danke, Erika! Für die Ernährung gibt es jetzt feste Wochenpläne.");
    await item.getByRole("button", { name: "Speichern" }).click();
    await expect(item.getByText("Antwort veröffentlicht.")).toBeVisible();
    await page.reload();
    await page.getByTestId("coach-own-reviews").scrollIntoViewIfNeeded();
    await shot(page, "3-coach-bewertungen");
    await page.context().clearCookies();

    // 4) Andere Nutzerin sieht Durchschnitt, Bewertungen, Antwort und den Echtheitshinweis
    const mia = await selfTracker("review-mia", "Mia Schulz");
    await login(page, mia.email, mia.password);
    await page.goto("/kunde/coach-finden");
    await expect(page.getByTestId("rating-summary").first()).toContainText("4,5");
    await shot(page, "4-nutzer-coach-liste");
    await page.goto(`/kunde/coach-finden/${org}`);
    const reviews = page.getByTestId("coach-reviews");
    await expect(reviews.getByTestId("review")).toHaveCount(2);
    await expect(reviews.getByText("Antwort von Lena Berger Coaching")).toBeVisible();
    await expect(reviews.getByText("Erika M.")).toBeVisible();
    await reviews.getByText("So stellen wir sicher, dass Bewertungen echt sind").click();
    await expect(reviews.getByText("Wir veröffentlichen positive wie negative Bewertungen.", { exact: false })).toBeVisible();
    await shot(page, "5-nutzer-steckbrief-bewertungen");
  } finally {
    await s.from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: flag });
    await s.from("system_settings").upsert({ key: "marketplace.min_listings", value: min });
  }
});
