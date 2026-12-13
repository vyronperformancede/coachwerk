import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { coachWithOrg, login, service } from "./fixtures";

const shot = async (page: import("@playwright/test").Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png`, fullPage: false });
};

/**
 * Vorlagen-Bibliothek: Coach übernimmt einen fertigen Trainings- und Ernährungsplan mit einem Klick.
 * Die Übernahme legt veröffentlichte Vorlagen der eigenen Organisation an; Lebensmittel kommen aus der Grunddatenbank.
 */
test("Coach übernimmt Trainings- und Ernährungsplan aus der Vorlagen-Bibliothek", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const { coach, orgId } = await coachWithOrg("tpl-lib");
  await login(page, coach.email, coach.password);

  // Einstieg über das Menü und die Trainingsseite
  await page.goto("/app/training");
  await expect(page.getByRole("link", { name: "Aus Bibliothek starten" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Aus Bibliothek starten" }).first().click();
  await expect(page).toHaveURL(/\/app\/vorlagen$/);
  await expect(page.getByRole("heading", { name: "Vorlagen-Bibliothek" })).toBeVisible();
  await expect(page.getByTestId("template-library").getByRole("listitem")).toHaveCount(8);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await shot(page, "1-bibliothek-training");

  // Vorschau mit Übungen aus der globalen Bibliothek
  await page.getByRole("link", { name: /Ganzkörper für Einsteiger/ }).click();
  await expect(page.getByRole("heading", { name: "Ganzkörper A" })).toBeVisible();
  await expect(page.getByText("Goblet Squat").first()).toBeVisible();
  await expect(page.getByText("3 × 8–12 Wdh. · RIR 2 · 90 s Pause").first()).toBeVisible();
  await shot(page, "2-vorschau-training");
  await page.getByRole("button", { name: "Als Vorlage übernehmen" }).click();
  await expect(page).toHaveURL(/\/app\/training\/[0-9a-f-]+\?vorlage=1/);
  await expect(page.getByText("Vorlage aus der Bibliothek übernommen.", { exact: false })).toBeVisible();
  await shot(page, "3-uebernommen-training");

  const s = service();
  const { data: programs } = await s.from("workout_programs").select("id, name, is_template, goal, workout_program_versions(status)").eq("organization_id", orgId);
  expect(programs).toHaveLength(1);
  expect(programs![0]).toMatchObject({ name: "Ganzkörper für Einsteiger (Studio)", is_template: true, goal: "Muskelaufbau und Technik lernen" });
  expect(programs![0].workout_program_versions.map((v) => v.status)).toEqual(["published"]);

  // Mehrwöchiger Plan mit Entlastungswoche
  await page.goto("/app/vorlagen/kraft-grunduebungen-4-wochen");
  await expect(page.getByRole("heading", { name: /Woche 4/ })).toBeVisible();
  await expect(page.getByText("Entlastung").first()).toBeVisible();

  // Ernährungsplan: Vorschau mit berechneten Werten aus der Grunddatenbank
  await page.goto("/app/vorlagen?tab=nutrition");
  await expect(page.getByTestId("template-library").getByRole("listitem")).toHaveCount(4);
  await shot(page, "4-bibliothek-ernaehrung");
  await page.getByRole("link", { name: /Fettabbau 1.800 kcal/ }).click();
  await expect(page.getByText("Magerquark").first()).toBeVisible();
  await expect(page.getByText(/Berechnet: 1\.7\d\d kcal/).first()).toBeVisible();
  await shot(page, "5-vorschau-ernaehrung");
  await page.getByRole("button", { name: "Als Vorlage übernehmen" }).click();
  await expect(page).toHaveURL(/\/app\/ernaehrung\/[0-9a-f-]+\?vorlage=1/);
  await expect(page.getByText("Vorlage aus der Bibliothek übernommen.", { exact: false })).toBeVisible();
  await shot(page, "6-uebernommen-ernaehrung");

  const { data: plans } = await s.from("nutrition_plans").select("id, is_template, nutrition_plan_versions(status, nutrition_days(kcal_target, meals(id)))").eq("organization_id", orgId);
  expect(plans).toHaveLength(1);
  const version = plans![0].nutrition_plan_versions[0];
  expect(version.status).toBe("published");
  expect(version.nutrition_days[0].kcal_target).toBe(1800);
  expect(version.nutrition_days[0].meals).toHaveLength(5);
  const { count: foodCount } = await s.from("foods").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("source", "bls");
  expect(foodCount).toBe(16);

  // Zweite Übernahme nutzt vorhandene Lebensmittel wieder (keine Duplikate)
  await page.goto("/app/vorlagen/fettabbau-1800-kcal");
  await page.getByRole("button", { name: "Als Vorlage übernehmen" }).click();
  await expect(page).toHaveURL(/\/app\/ernaehrung\/[0-9a-f-]+\?vorlage=1/);
  const { count: again } = await s.from("foods").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("source", "bls");
  expect(again).toBe(16);
});

test("Vorlagen-Bibliothek auf dem Smartphone ohne seitliches Scrollen und auf Türkisch", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { coach } = await coachWithOrg("tpl-lib-m");
  await login(page, coach.email, coach.password);
  for (const path of ["/app/vorlagen", "/app/vorlagen/push-pull-beine-6-tage", "/app/vorlagen/muskelaufbau-3000-kcal"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.goto("/app/vorlagen/muskelaufbau-3000-kcal");
  await shot(page, "7-vorschau-mobil");
  await page.context().addCookies([{ name: "cw_locale", value: "tr", url: page.url() }]);
  await page.goto("/app/vorlagen/ganzkoerper-zuhause");
  await expect(page.getByRole("heading", { name: "Evde tüm vücut" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Şablon olarak kullan" })).toBeVisible();
  await shot(page, "8-vorschau-tuerkisch-mobil");
});
