import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 8: Laborwerte und Zyklus-Tracker (standardmäßig aus, Freigabe nur durch den Kunden). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p8-coach");
  const mia = await clientFor(orgId, memberId, "Mia", "Muster");
  return { coach, orgId, mia };
}
const flags = (on: boolean) => service().from("feature_flags").update({ enabled: on }).in("key", ["module.lab_values", "module.cycle_tracking"]);
test.beforeAll(async () => { ctx = await setup(); });
test.afterAll(async () => { await flags(false); });

async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, path).toBeLessThanOrEqual(1);
}

test("Module sind ohne Schalter unsichtbar; mit Freischaltung dokumentiert die Kundin Werte und gibt sie frei", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  await flags(false);
  await service().from("organization_entitlement_overrides").upsert({ organization_id: ctx.orgId, extra_features: ["lab_values", "cycle_tracking"] });
  await login(page, ctx.mia.user.email, ctx.mia.user.password);
  await expect(page.getByRole("link", { name: "Laborwerte" })).toHaveCount(0);
  await page.goto("/kunde/laborwerte");
  await expect(page).toHaveURL(/\/kunde$/);

  await flags(true);
  await page.goto("/kunde/laborwerte");
  await page.getByLabel("Messwert").fill("Ferritin");
  await page.getByLabel("Einheit").fill("ng/ml");
  await page.getByLabel("Wert", { exact: true }).fill("450");
  await page.getByLabel("Referenz von").fill("30");
  await page.getByLabel("Referenz bis").fill("400");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("über eingetragenem Bereich")).toBeVisible();
  const csv = await page.request.get("/kunde/laborwerte/export");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Ferritin;450");
  await checkPage(page, "/kunde/laborwerte");

  // Coach sieht ohne Freigabe nichts
  const coachPage = await (await browser.newContext()).newPage();
  await login(coachPage, ctx.coach.email, ctx.coach.password);
  await coachPage.goto(`/app/kunden/${ctx.mia.id}`);
  await expect(coachPage.getByRole("link", { name: "Freigegebene Gesundheitsdaten" })).toHaveCount(0);

  await page.goto("/kunde/laborwerte");
  await page.getByLabel("Clara Coach").check();
  await page.getByRole("button", { name: "Freigaben speichern" }).click();
  await expect(page.getByText("Freigaben gespeichert.")).toBeVisible();

  await coachPage.reload();
  await coachPage.getByRole("link", { name: "Freigegebene Gesundheitsdaten" }).click();
  await expect(coachPage.getByRole("cell", { name: "Ferritin" })).toBeVisible();
  await checkPage(coachPage, `/app/kunden/${ctx.mia.id}/gesundheit`);
});

test("Zyklus-Tracker: freiwillig aktivieren, eintragen, vollständig löschen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await flags(true);
  await login(page, ctx.mia.user.email, ctx.mia.user.password);
  await page.goto("/kunde/zyklus");
  await page.getByLabel(/Ich möchte den Zyklus-Tracker freiwillig nutzen/).check();
  await page.getByRole("button", { name: "Zyklus-Tracker aktivieren" }).click();
  await expect(page.getByRole("heading", { name: "Tag eintragen" })).toBeVisible();
  await page.getByLabel("Blutung").selectOption("light");
  await page.getByLabel("Symptome").fill("Krämpfe, Müdigkeit");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Leicht · Krämpfe · Müdigkeit/)).toBeVisible();
  await checkPage(page, "/kunde/zyklus");
  await page.getByLabel("Ich möchte alle meine Zyklusdaten endgültig löschen.").check();
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByText("Alle Zyklusdaten wurden gelöscht.")).toBeVisible();
  const { data } = await service().from("cycle_entries").select("id").eq("client_id", ctx.mia.id);
  expect(data).toEqual([]);
});
