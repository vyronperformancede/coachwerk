import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { clientFor, coachWithOrg, individualProgram, isoDay, loggedSessions, login, service } from "./fixtures";

/**
 * KI-Assistent für Check-ins gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 * Optional: SCREENSHOT_DIR für Abnahme-Screenshots.
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
const shots = process.env.SCREENSHOT_DIR;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).eq("key", "module.ai_assistant"); });

async function checkin(orgId: string, clientId: string, offset: number, weight: number, energy: number, note: string | null) {
  const s = service();
  const id = randomUUID();
  const questions = [
    { key: "weight", kind: "number", label: "Körpergewicht", required: true, config: { unit: "kg", step: 0.1 }, metric_key: "weight" },
    { key: "energy", kind: "scale", label: "Energie (1–10)", required: true, config: { min: 1, max: 10 } },
    { key: "wins", kind: "long_text", label: "Was lief gut?", required: false, config: {} },
  ];
  await s.from("checkins").insert({ id, organization_id: orgId, client_id: clientId, title: "Wöchentlicher Check-in", questions, due_date: isoDay(offset), status: "submitted",
    submitted_at: new Date(`${isoDay(offset)}T10:00:00Z`).toISOString(), call_requested: offset === 0, client_note: note });
  await s.from("checkin_answers").insert([
    { checkin_id: id, organization_id: orgId, client_id: clientId, question_key: "weight", kind: "number", metric_key: "weight", value_number: weight },
    { checkin_id: id, organization_id: orgId, client_id: clientId, question_key: "energy", kind: "scale", value_number: energy },
    { checkin_id: id, organization_id: orgId, client_id: clientId, question_key: "wins", kind: "long_text", value_text: offset === 0 ? "Alle drei Trainings geschafft, Lena ist stolz." : "Wenig Schlaf." },
  ]);
  return id;
}

test("Coach erstellt geprüften KI-Entwurf zu einem Check-in", async ({ browser, page }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal auf Desktop");
  test.setTimeout(180_000);
  const s = service();
  await s.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_assistant");
  const { coach, orgId, memberId } = await coachWithOrg("ki-coach");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["ai_assistant"] });
  const client = await clientFor(orgId, memberId, "Lena", "Berg");
  const { exerciseId, exerciseName } = await individualProgram(orgId, client.id);
  await loggedSessions(orgId, client.id, exerciseId, exerciseName, [{ offset: -5, sets: [[60, 8], [60, 8], [60, 8]] }, { offset: -3, sets: [[62.5, 8], [62.5, 8]] }, { offset: -1, sets: [[65, 8], [65, 8]] }]);
  await checkin(orgId, client.id, -7, 73.1, 4, null);
  const current = await checkin(orgId, client.id, 0, 72.4, 6, "Woche war im Büro stressig, Mail an lena.berg@example.invalid ging nicht.");

  // 1. Organisation aktiviert den Assistenten (mit Bestätigung der Hinweise)
  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen#ki-assistent");
  const card = page.locator("#ki-assistent");
  await expect(card.getByText("Nicht aktiviert")).toBeVisible();
  await card.getByLabel(/Ich habe die Hinweise gelesen/).check();
  await card.getByRole("button", { name: "Aktivieren" }).click();
  await expect(card.getByText("Aktiv für deine Organisation")).toBeVisible();
  if (shots) await card.screenshot({ path: `${shots}/1-einstellungen-aktivieren.png` });

  // 2. Ohne Einwilligung des Kunden kein Entwurf
  await page.goto(`/app/check-ins/${current}`);
  await expect(page.getByText("Lena hat der KI-Auswertung (noch) nicht zugestimmt.")).toBeVisible();
  await expect(page.getByRole("button", { name: "KI-Entwurf erstellen" })).toHaveCount(0);

  // 3. Kunde willigt in seinen Einstellungen ein
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const cp = await ctx.newPage();
  await login(cp, client.user.email, client.user.password);
  await cp.goto("/kunde/einstellungen#ki-einwilligung");
  const consent = cp.locator("#ki-einwilligung");
  await expect(consent.getByText("KI-Unterstützung für deinen Coach")).toBeVisible();
  if (shots) { await consent.evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); }); await cp.screenshot({ path: `${shots}/2-kunde-einwilligung.png` }); }
  await consent.getByLabel(/Ich willige ein/).check();
  await consent.getByRole("button", { name: "Einwilligen" }).click();
  await expect(consent.getByText("Du hast eingewilligt.")).toBeVisible();
  await expect(cp.getByText("KI-Verarbeitung")).toBeVisible(); // in der Einwilligungsliste, widerrufbar
  await ctx.close();

  // 4. Coach erstellt den Entwurf
  await page.goto(`/app/check-ins/${current}`);
  const panel = page.getByTestId("ai-assistant");
  await panel.getByRole("button", { name: "KI-Entwurf erstellen" }).click();
  const draft = page.getByTestId("ai-draft");
  await expect(draft.getByText("Vorschläge für Plananpassungen")).toBeVisible({ timeout: 30_000 });
  const reply = draft.getByLabel("Antwortentwurf");
  await expect(reply).toHaveValue(/^Hallo Lena,/); // Platzhalter lokal zurückübersetzt

  // Übertragen wurde nichts Identifizierendes – nur Platzhalter
  const sent = await (await fetch(`${FAKE}/last`)).json();
  const payload = JSON.stringify(sent.body);
  expect(payload).not.toMatch(/Lena|Berg|lena\.berg@example\.invalid/);
  expect(payload).toContain("[PERSON_");
  expect(payload).toContain("Körpergewicht: 72.4 kg | 73.1 kg");
  expect(sent.body.model).toBe("claude-sonnet-5-5");
  expect(sent.headers["anthropic-beta"]).toContain("server-side-fallback");
  if (shots) {
    await page.setViewportSize({ width: 1440, height: 1500 });
    await panel.locator("xpath=ancestor::*[contains(@class,'rounded')][1]").screenshot({ path: `${shots}/3-coach-entwurf.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${shots}/4-checkin-seite.png` });
  }

  // 5. Nichts wird automatisch gesendet; erst nach Bearbeitung und Klick
  expect((await s.from("checkin_feedback").select("id").eq("checkin_id", current)).data).toEqual([]);
  await reply.fill("Hallo Lena,\n\nstarke Woche! Nächste Woche steigern wir die Kniebeuge auf 3×10. Ich melde mich wegen des Telefonats.");
  await draft.getByRole("button", { name: "Geprüft – als Feedback senden" }).click();
  await expect(page.getByText("Feedback gesendet.")).toBeVisible();
  await expect(page.getByTestId("feedback-list")).toContainText("steigern wir die Kniebeuge auf 3×10");
  // Kontingent zählt nur Funktion + Zeitpunkt
  expect((await s.from("ai_usage_events").select("feature").eq("organization_id", orgId)).data).toEqual([{ feature: "summarize_checkins" }]);
});
