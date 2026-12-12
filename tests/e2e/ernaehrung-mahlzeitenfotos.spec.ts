import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { account, clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Mahlzeitenfotos: Kunde fotografiert seinen Teller im Ernährungstagebuch, Coach sieht und kommentiert,
 * Kunde liest den Kommentar und antwortet. Selbst-Tracker nutzen Fotos ohne Kommentarfunktion.
 * Großes Handyfoto (4000 × 3000) wird im Browser verkleinert und serverseitig ohne Metadaten neu kodiert.
 */
async function plate(): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="3000">
    <rect width="100%" height="100%" fill="#3b2f2a"/>
    <circle cx="2000" cy="1500" r="1300" fill="#f4f1ea"/><circle cx="2000" cy="1500" r="1050" fill="#ffffff"/>
    <ellipse cx="1650" cy="1350" rx="420" ry="300" fill="#c58b4a"/>
    <circle cx="2350" cy="1250" r="260" fill="#3f8f3a"/><circle cx="2500" cy="1500" r="230" fill="#4fa046"/>
    <ellipse cx="2050" cy="1900" rx="480" ry="230" fill="#efe3c2"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).withMetadata({ exif: { IFD0: { Make: "TestPhone", Copyright: "GPS-Test" } } }).toBuffer();
}

async function addPhoto(page: Page, slot: string, name: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId(`slot-${slot}`).getByRole("button", { name: new RegExp(`Foto zu ${name} hinzufügen`) }).click();
  await (await chooser).setFiles({ name: "IMG_0001.jpg", mimeType: "image/jpeg", buffer: await plate() });
  await expect(page.getByText("Foto gespeichert.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId(`slot-${slot}`).getByRole("button", { name: `Foto öffnen: ${name}` })).toBeVisible();
}

test("Kunde fotografiert Teller, Coach kommentiert, Kunde antwortet", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "mobile");
  test.setTimeout(150_000);
  const { coach, orgId, memberId } = await coachWithOrg("meal-photos");
  const { id: clientId, user } = await clientFor(orgId, memberId, "Mara", "Mahl");

  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await addPhoto(page, "lunch", "Mittagessen");

  // Datei liegt privat, ist verkleinert und ohne EXIF
  const { data: files } = await service().from("files").select("id, mime_type, width, height, path").eq("client_id", clientId).eq("purpose", "meal_photo");
  expect(files).toHaveLength(1);
  expect(files![0].mime_type).toBe("image/jpeg");
  expect(Math.max(files![0].width!, files![0].height!)).toBeLessThanOrEqual(1600);
  const blob = (await service().storage.from("client-files").download(files![0].path)).data!;
  expect((await sharp(Buffer.from(await blob.arrayBuffer())).metadata()).exif).toBeUndefined();

  // Notiz ergänzen
  await page.getByTestId("slot-lunch").getByRole("button", { name: "Foto öffnen: Mittagessen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Notiz (optional)").fill("Kantine, halbe Portion Reis");
  await dialog.getByRole("button", { name: "Änderungen speichern" }).click();
  await expect(dialog.getByText("Gespeichert.")).toBeVisible();
  await expect(dialog.getByText("Noch kein Kommentar von deinem Coach.")).toBeVisible();
  const a11y = await new AxeBuilder({ page }).include("dialog").analyze();
  expect(a11y.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2-kunde-foto-notiz.png` });
  await dialog.getByRole("button", { name: "Schließen" }).click();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/1-kunde-tagebuch-foto.png` });

  // Coach: Hinweis, Übersicht in der Kundenakte, Kommentar
  const { data: notes } = await coach.client.from("notifications").select("type_key, params").eq("type_key", "coach.meal_photo");
  expect(notes).toEqual([{ type_key: "coach.meal_photo", params: {} }]);
  const coachCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "de-DE" });
  const cp = await coachCtx.newPage();
  await login(cp, coach.email, coach.password);
  await cp.goto(`/app/kunden/${clientId}`);
  await expect(cp.getByTestId("panel-meal-photos").getByText("1 ohne Kommentar")).toBeVisible();
  await cp.getByRole("link", { name: "Alle Mahlzeitenfotos" }).click();
  await expect(cp.getByRole("heading", { name: "Mahlzeitenfotos" })).toBeVisible();
  await expect(cp.getByText("„Kantine, halbe Portion Reis“")).toBeVisible();
  await cp.getByLabel("Kommentar").fill("Super Proteinquelle! Nimm beim nächsten Mal noch eine Handvoll Gemüse dazu.");
  await cp.getByRole("button", { name: "Kommentieren" }).click();
  await expect(cp.getByText("Kommentar gesendet.")).toBeVisible();
  await expect(cp.getByText("Ohne Kommentar")).toHaveCount(0);
  if (process.env.E2E_SHOTS) await cp.screenshot({ path: `${process.env.E2E_SHOTS}/3-coach-kommentar.png`, fullPage: true });

  // Kunde liest und antwortet
  await page.reload();
  await page.getByTestId("slot-lunch").getByRole("button", { name: "Foto öffnen: Mittagessen" }).click();
  await expect(dialog.getByText("Super Proteinquelle!", { exact: false })).toBeVisible();
  await dialog.getByLabel("Nachricht zum Foto").fill("Danke, mache ich!");
  await dialog.getByRole("button", { name: "Senden" }).click();
  await expect(dialog.getByText("Danke, mache ich!")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/4-kunde-kommentar.png` });

  await cp.reload();
  await expect(cp.getByText("Danke, mache ich!")).toBeVisible();

  // Kunde löscht das Foto: Datei weg
  await dialog.getByRole("button", { name: "Foto löschen" }).click();
  await dialog.getByRole("button", { name: "Wirklich löschen" }).click();
  await expect(page.getByTestId("slot-lunch").getByRole("button", { name: "Foto öffnen: Mittagessen" })).toHaveCount(0);
  expect((await service().from("files").select("id").eq("client_id", clientId).eq("purpose", "meal_photo")).data).toEqual([]);
  await coachCtx.close();
});

test("Selbst-Tracker: Foto ohne Kommentarbereich, auf Englisch", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const u = await account("meal-self", "Sam Self");
  await service().from("profiles").update({ account_type: "self" }).eq("id", u.id);
  const { data: org, error } = await u.client.rpc("create_personal_workspace");
  if (error) throw error;
  const { data: plan } = await service().from("subscription_plans").select("id").eq("key", "consumer_premium").single();
  await service().from("subscriptions").update({ plan_id: plan!.id, status: "active", trial_end: null }).eq("organization_id", org as string);
  await login(page, u.email, u.password);
  await page.context().addCookies([{ name: "cw_locale", value: "en", url: page.url() }]);
  await page.goto("/kunde/ernaehrung");
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("slot-dinner").getByRole("button", { name: /Add photo to Dinner/ }).click();
  await (await chooser).setFiles({ name: "dinner.jpg", mimeType: "image/jpeg", buffer: await plate() });
  await expect(page.getByText("Photo saved.")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("slot-dinner").getByRole("button", { name: "Open photo: Dinner" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Photos are private and visible only to you.", { exact: false })).toBeVisible();
  await expect(dialog.getByLabel("Message about this photo")).toHaveCount(0);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/5-selbst-tracker-englisch.png` });
});
