import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Speisekarten-Scanner gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).eq("key", "module.menu_ai"); });

test("Kunde scannt eine Speisekarte, bekommt passende Gerichte und trägt eines ein", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal (Smartphone-Kontext)");
  test.setTimeout(120_000);
  const s = service();
  const { orgId, memberId } = await coachWithOrg("menu-coach");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["nutrition", "menu_ai"] });
  const client = await clientFor(orgId, memberId, "Mila", "Sommer");
  await s.from("client_nutrition_settings").upsert({ client_id: client.id, organization_id: orgId, kcal_goal: 2000, protein_goal_g: 140, carbs_goal_g: 200, fat_goal_g: 70 });

  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await login(page, client.user.email, client.user.password);

  // Schalter aus: kein Einstieg, Seite leitet zurück
  await s.from("feature_flags").update({ enabled: false }).eq("key", "module.menu_ai");
  await page.goto("/kunde/ernaehrung");
  await expect(page.getByTestId("day-summary")).toBeVisible();
  await expect(page.getByTestId("menu-scan-link")).toHaveCount(0);
  await page.goto("/kunde/ernaehrung/speisekarte");
  await expect(page).toHaveURL(/\/kunde\/ernaehrung$/);

  // Schalter an: Einstieg im Tagebuch, Einwilligung, Foto, Ergebnis
  await s.from("feature_flags").update({ enabled: true }).eq("key", "module.menu_ai");
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("menu-scan-link").click();
  await expect(page.getByTestId("menu-consent-form")).toBeVisible();
  await page.getByTestId("menu-consent-form").getByRole("checkbox").check();
  await page.getByTestId("menu-consent-form").getByRole("button").click();
  await expect(page.getByTestId("menu-scanner")).toBeVisible();
  await expect(page.getByTestId("menu-scan-submit")).toBeDisabled();

  const photo = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#f4ecd8" } }).jpeg().toBuffer();
  await page.getByTestId("menu-photo-input").setInputFiles({ name: "karte.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByRole("button", { name: "Viel Eiweiß" }).click();
  await page.getByTestId("menu-scan-submit").click();
  await expect(page.getByTestId("menu-results")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("menu-target")).toContainText("1200\u00a0kcal");
  const dishes = page.getByTestId("menu-dish");
  await expect(dishes.first()).toContainText("Rindersteak");
  await expect(page.getByTestId("menu-scans-left")).toContainText("19");

  // Übertragen wurden nur Fotos, Restwerte und Wünsche – keine Namen oder E-Mail
  const sent = await (await fetch(`${FAKE}/last`)).json();
  const body = JSON.stringify(sent.body);
  expect(body).not.toContain("Mila");
  expect(body).not.toContain("Sommer");
  expect(body).not.toContain(client.user.email);
  expect(body).toContain("high_protein");
  expect(sent.body.messages[0].content.filter((c: { type: string }) => c.type === "image")).toHaveLength(1);

  // Eintragen → Schnelleintrag im Tagebuch
  await dishes.first().getByRole("combobox").selectOption("dinner");
  await dishes.first().getByRole("button", { name: "Eintragen" }).click();
  await expect(dishes.first().getByRole("status")).toContainText("Abendessen");
  const { data: logs } = await s.from("nutrition_logs").select("name, kcal, protein_g, slot").eq("client_id", client.id);
  expect(logs).toEqual([{ name: "Rindersteak (250 g) mit grünen Bohnen", kcal: 640, protein_g: 62, slot: "dinner" }]);
  await ctx.close();
});
