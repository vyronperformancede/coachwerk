import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 7b: eigene Coach-Website mit Profil, Angeboten und Kontaktformular. */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId } = await coachWithOrg("p7b-coach");
  const { data: org } = await service().from("organizations").select("slug").eq("id", orgId).single();
  await service().from("coaching_packages").insert({ organization_id: orgId, name: "Premium-Coaching", price_cents: 14900, billing: "monthly", description: "Training und Ernährung" });
  return { coach, orgId, slug: org!.slug as string };
}
test.beforeAll(async () => { ctx = await setup(); });

async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, path).toBeLessThanOrEqual(1);
}

test("Website gestalten, veröffentlichen und Anfrage über das Kontaktformular erhalten", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.getByRole("link", { name: "Website" }).first().click();
  await expect(page).toHaveURL(/\/app\/website$/);
  await expect(page.getByText("Deine Website ist noch nicht veröffentlicht.")).toBeVisible();

  // Profilfoto hochladen (wird serverseitig zu WebP verkleinert)
  const png = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#cfae5a" } }).png().toBuffer();
  await page.locator("form").filter({ has: page.locator("input[name=kind][value=photo]") }).locator("input[type=file]").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await page.locator("form").filter({ has: page.locator("input[name=kind][value=photo]") }).getByRole("button", { name: "Hochladen" }).click();
  await expect(page.getByTestId("site-photo")).toBeVisible();

  await page.getByLabel("Überschrift").fill("Kraft und Ernährung online");
  await page.getByLabel("Über mich").fill("Ich begleite dich zu mehr Kraft.");
  await page.getByRole("textbox", { name: /^Qualifikationen/ }).fill("Trainer-B-Lizenz");
  await page.getByLabel(/Premium-Coaching/).check();
  await page.getByLabel("Online", { exact: true }).check();
  await page.getByLabel("Website veröffentlichen").check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Zum Veröffentlichen brauchst du ein Impressum.")).toBeVisible();

  // Formular wurde zurückgesetzt: Angaben erneut eintragen, jetzt mit Impressum und Bestätigung
  await page.getByLabel("Überschrift").fill("Kraft und Ernährung online");
  await page.getByRole("textbox", { name: /^Qualifikationen/ }).fill("Trainer-B-Lizenz");
  await page.getByLabel(/Premium-Coaching/).check();
  await page.getByLabel("Ich bestätige, dass alle genannten Qualifikationen").check();
  await page.getByRole("textbox", { name: "Impressum" }).fill("Clara Coach\nMusterstraße 1\n12345 Musterstadt");
  await page.getByLabel("Website veröffentlichen").check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert. Deine Website ist online.")).toBeVisible();
  await checkPage(page, "/app/website");

  // Öffentliche Ansicht ohne Anmeldung
  const guest = await browser.newContext();
  const pub = await guest.newPage();
  await checkPage(pub, `/coach/${ctx.slug}`);
  await expect(pub.getByRole("heading", { level: 1, name: "Kraft und Ernährung online" })).toBeVisible();
  await expect(pub.getByText("Trainer-B-Lizenz")).toBeVisible();
  await expect(pub.getByText("Premium-Coaching")).toBeVisible();
  await expect(pub.getByText(/149,00\s€/)).toBeVisible();
  await expect(pub.locator("img[alt^='Profilfoto']")).toBeVisible();

  await pub.getByLabel("Vorname").fill("Lea");
  await pub.getByLabel("E-Mail-Adresse").fill("lea.website@example.com");
  await pub.getByLabel("Deine Nachricht").fill("Ich interessiere mich für das Premium-Coaching.");
  await pub.getByLabel(/Ich bin einverstanden/).check();
  await pub.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(pub.getByText("Danke! Deine Nachricht ist angekommen.")).toBeVisible();
  const { data: leads } = await service().from("leads").select("first_name, source").eq("organization_id", ctx.orgId);
  expect(leads).toEqual([{ first_name: "Lea", source: "website" }]);

  await pub.getByRole("link", { name: "Impressum" }).click();
  await expect(pub.getByText("Musterstraße 1")).toBeVisible();
  await checkPage(pub, `/coach/${ctx.slug}/datenschutz`);
  await guest.close();

  // Der Interessent erscheint im CRM
  await page.goto("/app/interessenten");
  await expect(page.getByText("Lea").first()).toBeVisible();
});

test("öffentliche Website auf Mobil und Tablet", async ({ page }, info) => {
  test.skip(info.project.name === "desktop");
  await service().from("coach_sites").upsert({ organization_id: ctx.orgId, headline: "Mobil-Test", about: "Text", imprint: "Clara Coach", published: true });
  await checkPage(page, `/coach/${ctx.slug}`);
});

test("unbekannte oder unveröffentlichte Website ist nicht erreichbar", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const res = await page.goto("/coach/gibt-es-nicht-123");
  expect(res?.status()).toBe(404);
});
