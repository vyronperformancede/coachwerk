import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Kühlschrank-Rezept gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).eq("key", "module.fridge_ai"); });

test("Kunde fotografiert den Kühlschrank, bekommt passende Rezepte, prüft Zutaten und trägt ein Rezept ein", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal (Smartphone-Kontext)");
  test.setTimeout(120_000);
  const s = service();
  const { orgId, memberId } = await coachWithOrg("fridge-coach");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["nutrition", "fridge_ai"] });
  const client = await clientFor(orgId, memberId, "Jana", "Winter");
  await s.from("client_nutrition_settings").upsert({ client_id: client.id, organization_id: orgId, kcal_goal: 2000, protein_goal_g: 140, carbs_goal_g: 200, fat_goal_g: 70 });

  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await login(page, client.user.email, client.user.password);

  // Schalter aus: kein Einstieg, Seite leitet zurück
  await s.from("feature_flags").update({ enabled: false }).eq("key", "module.fridge_ai");
  await page.goto("/kunde/ernaehrung");
  await expect(page.getByTestId("day-summary")).toBeVisible();
  await expect(page.getByTestId("fridge-link")).toHaveCount(0);
  await page.goto("/kunde/ernaehrung/kuehlschrank");
  await expect(page).toHaveURL(/\/kunde\/ernaehrung$/);

  // Schalter an: Einstieg im Tagebuch, Einwilligung, Foto, Ergebnis
  await s.from("feature_flags").update({ enabled: true }).eq("key", "module.fridge_ai");
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("fridge-link").click();
  await expect(page.getByTestId("fridge-consent-form")).toBeVisible();
  await page.getByTestId("fridge-consent-form").getByRole("checkbox").check();
  await page.getByTestId("fridge-consent-form").getByRole("button").click();
  await expect(page.getByTestId("fridge-form")).toBeVisible();
  await expect(page.getByTestId("fridge-submit")).toBeDisabled();

  const photo = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#e8eef2" } }).jpeg().toBuffer();
  await page.getByTestId("fridge-photo-input").setInputFiles({ name: "kuehlschrank.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByTestId("fridge-extra").fill("Haferflocken");
  await page.getByRole("button", { name: "Viel Eiweiß" }).click();
  await page.getByTestId("fridge-submit").click();
  await expect(page.getByTestId("fridge-results")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("fridge-target")).toContainText("1200\u00a0kcal");
  const recipes = page.getByTestId("fridge-recipe");
  await expect(recipes).toHaveCount(3);
  await expect(recipes.first()).toContainText("Hähnchen-Gemüse-Pfanne");
  await expect(recipes.first()).toContainText("Zubereitung");
  await expect(page.getByTestId("fridge-scans-left")).toContainText("19");

  // Übertragen wurden nur Fotos, Restwerte, Wünsche und Zutaten – keine Namen oder E-Mail
  let sent = await (await fetch(`${FAKE}/last`)).json();
  let body = JSON.stringify(sent.body);
  expect(body).not.toContain("Jana");
  expect(body).not.toContain("Winter");
  expect(body).not.toContain(client.user.email);
  expect(body).toContain("high_protein");
  expect(body).toContain("<zutaten>Haferflocken</zutaten>");
  expect(sent.body.messages[0].content.filter((c: { type: string }) => c.type === "image")).toHaveLength(1);

  // Zutat abwählen und ohne Foto neu vorschlagen
  await page.getByTestId("fridge-ingredients").getByRole("button", { name: "Feta" }).click();
  await page.getByTestId("fridge-refine").click();
  await expect(page.getByTestId("fridge-scans-left")).toContainText("18", { timeout: 30_000 });
  sent = await (await fetch(`${FAKE}/last`)).json();
  body = JSON.stringify(sent.body);
  expect(sent.body.messages[0].content.filter((c: { type: string }) => c.type === "image")).toHaveLength(0);
  expect(body).toContain("Vorhandene Zutaten");
  expect(body).not.toContain("Feta,");

  // Eintragen → Schnelleintrag im Tagebuch
  await recipes.first().getByRole("combobox").selectOption("dinner");
  await recipes.first().getByRole("button", { name: "Eintragen" }).click();
  await expect(recipes.first().getByRole("status")).toContainText("Abendessen");
  const { data: logs } = await s.from("nutrition_logs").select("name, kcal, protein_g, slot").eq("client_id", client.id);
  expect(logs).toEqual([{ name: "Hähnchen-Gemüse-Pfanne mit Kräuterquark", kcal: 560, protein_g: 62, slot: "dinner" }]);
  await ctx.close();
});
