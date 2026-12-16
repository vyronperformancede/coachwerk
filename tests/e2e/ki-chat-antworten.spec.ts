import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * KI-Antwortvorschläge im Coach-Chat gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 * Optional: SCREENSHOT_DIR für Abnahme-Screenshots.
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
const shots = process.env.SCREENSHOT_DIR;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).eq("key", "module.ai_chat_reply"); });

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

test("Coach bekommt Antwortvorschläge im eigenen Stil und sendet erst nach Klick", async ({ browser, page }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal auf Desktop");
  test.setTimeout(180_000);
  const s = service();
  await s.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_chat_reply");
  const { coach, orgId, memberId } = await coachWithOrg("chat-ki");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["ai_chat_reply"] });
  const lena = await clientFor(orgId, memberId, "Lena", "Berg");
  const tom = await clientFor(orgId, memberId, "Tom", "Kraus");
  const max = await clientFor(orgId, memberId, "Max", "Ohnezustimmung");
  const conv = async (clientId: string) => (await coach.client.rpc("ensure_direct_conversation", { p_client: clientId })).data as string;
  const [convLena, convTom, convMax] = [await conv(lena.id), await conv(tom.id), await conv(max.id)];
  const msg = (c: string, sender: string, body: string, at: string) => ({ id: randomUUID(), conversation_id: c, organization_id: orgId, sender_id: sender, kind: "text", body, created_at: at });
  await s.from("messages").insert([
    msg(convTom, tom.user.id, "Training erledigt, war hart!", minutesAgo(3000)),
    msg(convTom, coach.id, "Stark, Tom! Genau so 💪 Morgen locker Cardio, dann sind die Beine wieder fit. Du packst das!", minutesAgo(2990)),
    msg(convMax, coach.id, "Max, geheimes Detail: Hochzeit am 3. Mai, deshalb Diät bis dahin.", minutesAgo(2000)),
    msg(convLena, coach.id, "Hey Lena, wie fühlen sich die Beine nach Samstag an?", minutesAgo(90)),
    msg(convLena, lena.user.id, "Noch ziemlich Muskelkater 😅 Kann ich heute statt Beine Oberkörper machen? Erreichst du mich unter 0171 2345678?", minutesAgo(12)),
  ]);
  // Tom hat eingewilligt (seine Chats dienen als Stilbeispiele), Max nicht
  const doc = (await s.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_chat_reply").single()).data!;
  await s.from("consent_records").insert({ user_id: tom.user.id, consent_document_id: doc.id, granted: true, source: "web" });

  // 1. Organisation aktiviert die Funktion und hinterlegt Stil-Hinweise
  await login(page, coach.email, coach.password);
  await page.goto("/app/nachrichten/einstellungen#ki-antworten");
  const card = page.getByTestId("chat-reply-settings");
  await expect(card.getByText("Nicht aktiviert")).toBeVisible();
  await card.getByLabel(/Ich habe die Hinweise gelesen/).check();
  await card.getByRole("button", { name: "Aktivieren" }).click();
  await expect(card.getByText("Aktiv für deine Organisation")).toBeVisible();
  await card.getByLabel(/Deine Stil-Hinweise/).fill("Ich duze, schreibe kurz und locker, ende oft mit „Du packst das!“");
  await card.getByRole("button", { name: "Speichern" }).click();
  await expect(card.getByText("Änderungen gespeichert.")).toBeVisible();
  if (shots) await card.screenshot({ path: `${shots}/1-einstellungen.png` });

  // 2. Ohne Einwilligung von Lena nur ein Hinweis
  await page.goto(`/app/nachrichten/${convLena}`);
  await page.getByTestId("chat-reply-button").click();
  await expect(page.getByTestId("chat-reply-panel")).toContainText("noch nicht zugestimmt");

  // 3. Lena willigt in ihrer App ein
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const cp = await ctx.newPage();
  await login(cp, lena.user.email, lena.user.password);
  await cp.goto("/kunde/einstellungen#ki-chat-einwilligung");
  const consent = cp.locator("#ki-chat-einwilligung");
  await expect(consent.getByText("KI-Unterstützung im Chat")).toBeVisible();
  if (shots) { await consent.evaluate((el) => { el.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); }); await cp.screenshot({ path: `${shots}/2-kunde-einwilligung.png` }); }
  await consent.getByLabel(/Ich willige ein/).check();
  await consent.getByRole("button", { name: "Einwilligen" }).click();
  await expect(consent.getByText("Du hast eingewilligt.")).toBeVisible();
  await ctx.close();

  // 4. Coach lässt sich Vorschläge machen
  await page.reload();
  await page.getByTestId("chat-reply-button").click();
  const panel = page.getByTestId("chat-reply-panel");
  await expect(panel.getByTestId("chat-reply-suggestion")).toHaveCount(3, { timeout: 30_000 });
  await expect(panel.getByTestId("chat-reply-suggestion").first()).toContainText("Klar Lena, mach heute Oberkörper"); // Platzhalter lokal zurückübersetzt
  if (shots) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: `${shots}/3-coach-vorschlaege.png` });
  }

  // Übertragen: nur Platzhalter statt Namen/Telefonnummern; Stil aus Toms Chat, nichts aus Max' Chat (keine Einwilligung)
  const sent = await (await fetch(`${FAKE}/last`)).json();
  const payload = JSON.stringify(sent.body);
  expect(payload).not.toMatch(/Lena|Berg|Tom|0171 2345678/);
  expect(payload).toContain("[PERSON_");
  expect(payload).toContain("Du packst das!");
  expect(payload).toContain("Genau so 💪 Morgen locker Cardio");
  expect(payload).not.toContain("Hochzeit");
  expect(sent.body.model).toBe("claude-sonnet-5-5");
  expect(sent.headers["anthropic-beta"]).toContain("server-side-fallback");

  // 5. Übernehmen setzt nur den Text ein – gesendet wird erst per Klick
  const before = (await s.from("messages").select("id").eq("conversation_id", convLena)).data!.length;
  await panel.getByTestId("chat-reply-suggestion").nth(1).getByRole("button", { name: "Übernehmen" }).click();
  const box = page.getByRole("textbox", { name: "Nachricht", exact: true });
  await expect(box).toHaveValue(/^Hey Lena, guter Plan!/);
  expect((await s.from("messages").select("id").eq("conversation_id", convLena)).data!.length).toBe(before);
  await box.fill("Hey Lena, guter Plan! Mach heute Oberkörper, Beine holen wir Donnerstag nach. Du packst das! 💪");
  if (shots) await page.screenshot({ path: `${shots}/4-uebernommen.png` });
  await box.press("Enter");
  await expect(page.getByText("Beine holen wir Donnerstag nach")).toBeVisible();
  await expect.poll(async () => (await s.from("messages").select("id").eq("conversation_id", convLena)).data!.length).toBe(before + 1);
  // Kontingent zählt nur Funktion + Zeitpunkt
  expect((await s.from("ai_usage_events").select("feature").eq("organization_id", orgId)).data).toEqual([{ feature: "message_draft" }]);
});
