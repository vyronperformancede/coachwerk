import { expect, test } from "@playwright/test";
import { coachWithOrg, login, service } from "./fixtures";
import { createE2EUser } from "./admin-setup";

/** Super-Admin vergibt einer Organisation einen Tarif ohne Stripe; der Coach sieht ihn im Abo-Bereich. */
test("Super-Admin vergibt Enterprise ohne Stripe, Coach sieht die Freischaltung", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  const { coach, orgId } = await coachWithOrg("grant-coach");
  const { data: org } = await service().from("organizations").select("slug").eq("id", orgId).single();
  const sa = await createE2EUser("grant-admin", { superAdmin: true });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  // Plattform-Admin ohne eigene Organisation landet nach der Anmeldung im Super-Admin-Bereich, nicht im Onboarding
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto(`/admin/organisationen?q=${org!.slug}`);
  const section = page.locator('[data-section="grant"]');
  await section.getByText("Tarif ohne Stripe").click();
  // Testphase verlängern ist im Testtarif möglich
  await expect(section.getByRole("button", { name: "Testphase verlängern" })).toBeVisible();
  const form = section.locator("form").filter({ has: page.getByRole("button", { name: "Tarif vergeben" }) });
  await form.getByLabel("Tarif").selectOption("enterprise");
  await form.getByLabel("Begründung (wird protokolliert)").fill("Testzugang zum Ansehen aller Funktionen");
  await form.getByRole("button", { name: "Tarif vergeben" }).click();
  await expect(form.getByText("Tarif vergeben.")).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-section="grant"] summary')).toContainText("unbefristet");

  const ctx = await browser.newContext();
  const cp = await ctx.newPage();
  await login(cp, coach.email, coach.password);
  await cp.goto("/app/einstellungen/abo");
  await expect(cp.getByText("Vom Plattform-Team freigeschaltet (unbefristet).")).toBeVisible();
  await expect(cp.getByRole("link", { name: "API & Webhooks" })).toBeVisible();
  await ctx.close();
});
