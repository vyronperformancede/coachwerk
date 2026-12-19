import { expect, test, type Page } from "@playwright/test";
import { createE2EUser } from "./admin-setup";

/** Super-Admin wechselt mit dem eigenen Konto zwischen Coach, Klient und Selbst-Tracker samt Tarif. */
const shots = process.env.VIEW_AS_SHOTS;
const shot = async (page: Page, name: string, project: string) => {
  if (!shots) return;
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${shots}/${project}-${name}.png` });
};

test("Super-Admin: Ansicht als Coach, Klient und Selbst-Tracker mit Tarifwahl", async ({ page }, info) => {
  test.setTimeout(180_000);
  const p = info.project.name;
  const sa = await createE2EUser("viewas-admin", { superAdmin: true });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/ansicht");
  await expect(page.getByRole("heading", { name: "Ansicht wechseln", level: 1 })).toBeVisible();
  await shot(page, "1-admin-ansicht", p);

  // Coach im Tarif Starter
  await page.getByTestId("view-as-coach").getByLabel("Tarif").selectOption("starter");
  await page.getByTestId("view-as-open-coach").click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByTestId("view-as-bar")).toContainText("Admin-Ansicht: Coach, Starter");
  await shot(page, "2-coach-starter", p);

  // Über die Leiste zum Klienten im Tarif Business
  const bar = page.getByTestId("view-as-bar");
  await bar.getByLabel("Ansicht").selectOption("client");
  await bar.getByLabel("Tarif").selectOption("business");
  await bar.getByTestId("view-as-switch").click();
  await expect(page).toHaveURL(/\/kunde$/);
  await expect(page.getByTestId("view-as-bar")).toContainText("Admin-Ansicht: Klient, Business");
  await shot(page, "3-klient-business", p);

  // Selbst-Tracker mit Plus
  await bar.getByLabel("Ansicht").selectOption("self");
  await bar.getByLabel("Tarif").selectOption("consumer_plus");
  await bar.getByTestId("view-as-switch").click();
  await expect(page.getByTestId("view-as-bar")).toContainText("Admin-Ansicht: Selbst-Tracker, Plus", { timeout: 15_000 });
  await shot(page, "4-selbst-tracker-plus", p);

  // Zurück zum Admin; /app zeigt danach nicht mehr den Test-Bereich
  await page.getByTestId("view-as-leave").click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/admin$/);
});
