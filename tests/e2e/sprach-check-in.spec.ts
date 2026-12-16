import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { clientFor, coachWithOrg, isoDay, login, service } from "./fixtures";
import { VOICE_TRANSCRIPT } from "./support/voice-demo.mjs";

/**
 * Check-in per Sprache gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Die Spracherkennung des Browsers gibt es im Test nicht – der Text wird getippt (gleicher Weg wie nach dem Diktat).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 * Optional: SCREENSHOT_DIR für Abnahme-Screenshots.
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
const shots = process.env.SCREENSHOT_DIR;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).eq("key", "module.ai_voice_checkin"); });

const q = (key: string, kind: string, label: string, config: Record<string, unknown> = {}, required = false) => ({ key, kind, label, required, config, metric_key: null });
const QUESTIONS = [
  q("weight", "number", "Körpergewicht", { min: 20, max: 400, step: 0.1, unit: "kg" }, true),
  q("training_adherence", "scale", "Trainingsbeteiligung", { min: 1, max: 10, step: 1 }),
  q("nutrition_adherence", "scale", "Ernährungsumsetzung", { min: 1, max: 10, step: 1 }),
  q("sleep_hours", "number", "Schlafdauer pro Nacht (Durchschnitt)", { min: 0, max: 24, step: 0.5, unit: "h" }),
  q("sleep_quality", "scale", "Schlafqualität", { min: 1, max: 10, step: 1 }),
  q("energy", "scale", "Energielevel", { min: 1, max: 10, step: 1 }),
  q("stress", "scale", "Stresslevel", { min: 1, max: 10, step: 1 }),
  q("steps", "number", "Schritte pro Tag (Durchschnitt)", { min: 0, max: 100000, step: 1 }),
  q("photo_front", "photo", "Fortschrittsbild vorne"),
  q("week_review", "long_text", "Wie lief deine Woche?"),
];

test("Kunde spricht den Check-in ein, KI füllt vor, Coach sieht die Zusammenfassung", async ({ browser, page }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal (Kunde mobil, Coach Desktop)");
  test.setTimeout(180_000);
  const s = service();
  await s.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_voice_checkin");
  const { coach, orgId, memberId } = await coachWithOrg("voice-ci");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["ai_voice_checkin"] });
  const lena = await clientFor(orgId, memberId, "Lena", "Berg");
  const checkinId = randomUUID();
  await s.from("checkins").insert({ id: checkinId, organization_id: orgId, client_id: lena.id, title: "Wöchentlicher Check-in", questions: QUESTIONS, due_date: isoDay(0) });

  // 1. Organisation aktiviert die Funktion
  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen#sprach-check-in");
  const card = page.locator("#sprach-check-in");
  await expect(card.getByText("Check-in per Sprache").first()).toBeVisible();
  await card.getByLabel(/Ich habe die Hinweise gelesen/).check();
  await card.getByRole("button", { name: "Check-in per Sprache aktivieren" }).click();
  await expect(card.getByRole("button", { name: "Deaktivieren" })).toBeVisible();
  if (shots) await card.screenshot({ path: `${shots}/1-coach-einstellungen.png` });

  // 2. Lena öffnet den Check-in auf dem Handy und willigt ein
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cp = await ctx.newPage();
  await login(cp, lena.user.email, lena.user.password);
  await cp.goto(`/kunde/check-ins/${checkinId}`);
  const consent = cp.getByTestId("voice-consent");
  await expect(consent).toBeVisible();
  if (shots) await cp.screenshot({ path: `${shots}/2-kunde-einwilligung.png` });
  await consent.getByLabel(/Ich willige ein/).check();
  await consent.getByRole("button", { name: "Einwilligen und loslegen" }).click();
  const panel = cp.getByTestId("voice-checkin");
  await expect(panel).toBeVisible();

  // 3. Text (wie nach dem Diktat) + Ausfüllen lassen; Name und Medikamentensatz dürfen nicht übertragen werden
  const said = `${VOICE_TRANSCRIPT.de} Lena hier übrigens. Ich nehme seit Montag ein Medikament gegen Heuschnupfen.`;
  await panel.getByTestId("voice-text").fill(said);
  await panel.getByTestId("voice-fill").click();
  await expect(panel.getByText("9 Antworten vorausgefüllt")).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByText(/Medikamenten, Diagnosen oder Behandlungen wurden nicht an die KI geschickt/)).toBeVisible();
  await expect(panel.getByTestId("voice-summary")).toContainText("Linkes Knie zwickt");
  await expect(cp.getByTestId("answer-weight").getByRole("spinbutton")).toHaveValue("82.4");
  await expect(cp.getByTestId("answer-weight").getByText("von KI ausgefüllt")).toBeVisible();
  await expect(cp.getByTestId("answer-energy").getByRole("radio", { name: "8" })).toHaveAttribute("aria-checked", "true");
  await expect(cp.getByTestId("answer-week_review").getByRole("textbox")).toHaveValue(/Alle vier Trainings geschafft/);
  await expect(cp.getByTestId("answer-photo_front").getByText("von KI ausgefüllt")).toHaveCount(0);
  await expect(cp.locator("#ci-note")).toHaveValue(/Dienstreise/);
  if (shots) {
    await panel.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await cp.screenshot({ path: `${shots}/3-kunde-ausgefuellt.png` });
    await cp.getByTestId("answer-weight").evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); });
    await cp.screenshot({ path: `${shots}/4-kunde-antworten.png` });
  }
  const sent = await (await fetch(`${FAKE}/last`)).json();
  const payload = JSON.stringify(sent.body);
  expect(payload).not.toMatch(/Lena|Berg|Medikament|Heuschnupfen/);
  expect(payload).toContain("[PERSON_");
  expect(payload).toContain("82,4 Kilo");
  expect(payload).not.toContain("photo_front");
  expect(sent.body.model).toBe("claude-sonnet-5-5");
  expect(sent.headers["anthropic-beta"]).toContain("server-side-fallback");

  // Coach sieht vor dem Einreichen nichts
  expect((await coach.client.from("checkin_voice_notes").select("checkin_id").eq("checkin_id", checkinId)).data).toEqual([]);

  // 4. Lena ändert eine Antwort (Kennzeichen verschwindet) und reicht selbst ein
  await cp.getByTestId("answer-stress").getByRole("radio", { name: "6" }).click();
  await expect(cp.getByTestId("answer-stress").getByText("von KI ausgefüllt")).toHaveCount(0);
  await cp.getByRole("button", { name: "Check-in absenden" }).click();
  await cp.waitForURL(/\/kunde\/check-ins\?sent=1/);
  await ctx.close();

  // 5. Coach sieht Zusammenfassung, Stichpunkte und den vollständigen Text (inkl. des nicht übertragenen Satzes)
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/app/check-ins/${checkinId}`);
  const note = page.getByTestId("voice-note");
  await expect(note).toContainText("Gute Trainingswoche");
  await expect(note).toContainText("Mittwoch und Donnerstag Dienstreise");
  await note.getByText("Text des Kunden").click();
  await expect(note).toContainText("Heuschnupfen");
  await expect(page.getByTestId("checkin-answers")).toContainText("82,4");
  if (shots) await page.screenshot({ path: `${shots}/5-coach-zusammenfassung.png` });
  // Kontingent zählt nur Funktion + Zeitpunkt
  expect((await s.from("ai_usage_events").select("feature").eq("organization_id", orgId)).data).toEqual([{ feature: "voice_checkin" }]);
});
