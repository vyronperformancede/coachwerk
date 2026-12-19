import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { coachWithOrg, login, service } from "./fixtures";
import { latestLinkFor } from "./mailpit";

/** Eigene E-Mail-Adresse ändern: Bestätigung per Link an alte und neue Adresse, danach Anmeldung mit der neuen. */
test("Coach ändert die E-Mail-Adresse mit doppelter Bestätigung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  const { coach } = await coachWithOrg("mailchange");
  const next = `mailchange-neu-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen#email");
  const panel = page.getByTestId("email-change");
  await expect(panel).toContainText(coach.email);
  await panel.getByLabel("Neue E-Mail-Adresse").fill(coach.email);
  await panel.getByTestId("email-change-submit").click();
  await expect(panel).toContainText("Das ist schon deine aktuelle Adresse.");
  await panel.getByLabel("Neue E-Mail-Adresse").fill(next);
  await panel.getByTestId("email-change-submit").click();
  await expect(panel).toContainText("Fast geschafft");
  if (process.env.EMAIL_SHOTS) { await panel.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.EMAIL_SHOTS}/desktop-2-gesendet.png` }); }

  // Erster Link (alte Adresse): nur Teilbestätigung
  await page.goto(await latestLinkFor(coach.email));
  await expect(page).toHaveURL(/\/app\/einstellungen\?email=teilweise/);
  await expect(page.getByTestId("email-change")).toContainText("ein Link ist bestätigt");
  // Zweiter Link (neue Adresse): Änderung aktiv
  await page.goto(await latestLinkFor(next));
  await expect(page).toHaveURL(/\/app\/einstellungen\?email=geaendert/);
  await expect(page.getByTestId("email-change")).toContainText("Deine E-Mail-Adresse ist geändert");
  await expect(page.getByTestId("email-change")).toContainText(next);
  if (process.env.EMAIL_SHOTS) { await page.waitForTimeout(800); await page.screenshot({ path: `${process.env.EMAIL_SHOTS}/desktop-3-geaendert.png` }); }
  const { data } = await service().auth.admin.getUserById(coach.id);
  expect(data.user?.email).toBe(next);
});
