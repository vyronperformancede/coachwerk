import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login } from "./fixtures";

/** Trainings-Werkzeuge im Workout-Tracker: Scheiben-Rechner, Übung tauschen, Intervall-Timer. */
test("Scheiben-Rechner, Übung tauschen und Intervall-Timer im Training", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "Smartphone-Ablauf");
  const { orgId, memberId } = await coachWithOrg("tw-coach");
  const { user } = await clientFor(orgId, memberId, "Tom", "Werkzeug");
  await login(page, user.email, user.password);

  await page.goto("/kunde/training");
  await page.getByRole("link", { name: "Freies Training" }).click();
  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Übung suchen …").fill("Bankdrücken");
  await dialog.getByRole("button", { name: /^Bankdrücken Brust/ }).click();
  const ex = page.getByTestId("exercise-0");

  // Scheiben-Rechner: 100 kg auf der 20-kg-Stange = 25 + 15 je Seite, Gewicht wird übernommen
  await ex.getByTestId("plates-open").click();
  const plates = page.getByTestId("plate-calculator");
  await plates.getByLabel("Zielgewicht (kg)").fill("100");
  await expect(plates).toContainText("25 kg + 15 kg");
  await plates.getByTestId("plates-use").click();
  await expect(ex.getByLabel("kg 1")).toHaveValue("100");

  // Übung tauschen: ähnliche Übungen, ursprüngliche Übung bleibt sichtbar
  await ex.getByTestId("swap-open").click();
  const swap = page.getByTestId("swap-sheet");
  await expect(swap).toContainText("Ähnliche Übungen");
  const first = swap.locator("ul button").first();
  const name = (await first.locator("span span").first().textContent())?.trim() ?? "";
  await first.click();
  await expect(ex.locator("h2")).toContainText(name);
  await expect(ex).toContainText("Ursprünglich geplant: Bankdrücken");

  // Intervall-Timer läuft
  await page.getByTestId("tracker-timer").click();
  const timer = page.getByTestId("interval-timer");
  await timer.getByTestId("timer-start").click();
  await expect(timer.getByTestId("timer-display")).not.toHaveText("04:00");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
