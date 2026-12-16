import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, loggedSessions, individualProgram } from "./fixtures";

/** Erweiterung Paket 2: Roadmap, Wochenberichte, Kundenbindung, Leistungstests (synthetische Daten). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p2-coach");
  const lea = await clientFor(orgId, memberId, "Lea", "Langzeit");
  const prog = await individualProgram(orgId, lea.id);
  await loggedSessions(orgId, lea.id, prog.exerciseId, prog.exerciseName, [{ offset: -3, sets: [[50, 10], [50, 10]] }]);
  return { coach, orgId, lea };
}
test.beforeAll(async () => { ctx = await setup(); });

test("Coach: Roadmap, Bericht freigeben und senden, Befragung, Leistungstest", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);

  // Roadmap
  await page.goto(`/app/kunden/${ctx.lea.id}/roadmap`);
  await page.getByLabel("Art").selectOption("milestone");
  await page.getByLabel("Titel").fill("Erste 10 km");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByText("Eintrag hinzugefügt.")).toBeVisible();
  await expect(page.getByText("Erste 10 km").first()).toBeVisible();

  // Wochenbericht: Entwurf → Freigabe → Versand
  await page.goto(`/app/berichte/neu?kunde=${ctx.lea.id}`);
  await page.getByRole("button", { name: "Entwurf anlegen" }).click();
  await expect(page).toHaveURL(/\/app\/berichte\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Freigeben" }).click();
  await page.getByRole("button", { name: "An Kunden senden" }).click();
  await expect(page.getByText(/Versendet am/)).toBeVisible();

  // Befragung anlegen und senden
  await page.goto("/app/kundenbindung?tab=surveys");
  await page.getByRole("button", { name: "Befragung anlegen" }).click();
  await expect(page.getByText("Befragung angelegt.")).toBeVisible();
  await page.getByTestId("survey-list").getByRole("link").first().click();
  await page.getByLabel("Lea Langzeit").check();
  await page.getByRole("button", { name: "Senden", exact: true }).click();
  await expect(page.getByText("1 Anfrage(n) verschickt.")).toBeVisible();

  // Leistungstest: Vorlage, Durchführung, Ergebnisse, freigeben
  await page.goto("/app/assessments");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Vorlage gespeichert.")).toBeVisible();
  await page.goto(`/app/kunden/${ctx.lea.id}/assessments`);
  await page.getByRole("button", { name: "Anlegen" }).click();
  await expect(page.getByTestId("assessment-detail")).toBeVisible();
  await page.getByLabel("Liegestütze (max.)", { exact: true }).fill("18");
  await page.getByLabel("Unterarmstütz (Plank)", { exact: true }).fill("75");
  await page.getByRole("button", { name: "Ergebnisse speichern" }).click();
  await expect(page.getByText("Ergebnisse gespeichert.")).toBeVisible();
  await page.getByLabel("Für den Kunden sichtbar").check();
  await page.getByLabel("Kommentar des Coaches").fill("Solider Start.");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(page.getByTestId("assessment-comparison")).toContainText("18");

  // Kundenbindung: Hinweise sachlich mit Grund
  await page.goto("/app/kundenbindung?tab=overview&alle=1");
  await expect(page.getByTestId("engagement-list")).toContainText("Lea Langzeit");
  await expect(page.getByTestId("engagement-list")).toContainText("Befragung offen");
});

test("Kunde: Roadmap, Bericht, Feedback freiwillig beantworten, geteilter Test", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.lea.user.email, ctx.lea.user.password);
  await page.goto("/kunde/roadmap");
  await expect(page.getByText("Erste 10 km").first()).toBeVisible();

  await page.goto("/kunde/berichte");
  await page.getByRole("main").getByRole("link", { name: /Wochenbericht/ }).first().click();
  await expect(page).toHaveURL(/\/kunde\/berichte\/[0-9a-f-]{36}/);

  await page.goto("/kunde/feedback");
  await page.getByRole("link", { name: /Wie zufrieden/ }).click();
  await page.getByText("4", { exact: true }).first().click();
  await page.getByLabel(/Was gefällt dir besonders gut/).fill("Klare Pläne");
  await page.getByRole("button", { name: "Antworten senden" }).click();
  await expect(page.getByText("Danke für deine Rückmeldung!")).toBeVisible();

  await page.goto("/kunde/tests");
  await expect(page.getByTestId("assessment-comparison")).toContainText("75");
  await expect(page.getByText("Solider Start.")).toBeVisible();
});

async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  // Responsiv: kein horizontales Scrollen der Seite
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, path).toBeLessThanOrEqual(1);
}

test("Barrierefreiheit und Responsivität der neuen Seiten", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  for (const path of ["/app/kundenbindung", "/app/kundenbindung?tab=surveys", "/app/berichte", "/app/assessments", `/app/kunden/${ctx.lea.id}/assessments`, `/app/kunden/${ctx.lea.id}/roadmap`, "/app/roadmap-vorlagen"]) {
    await checkPage(page, path);
  }
  await page.context().clearCookies();
  await login(page, ctx.lea.user.email, ctx.lea.user.password);
  for (const path of ["/kunde/roadmap", "/kunde/berichte", "/kunde/feedback", "/kunde/tests"]) await checkPage(page, path);
});
