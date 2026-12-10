import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, individualProgram, login, loggedSessions, submittedCheckin } from "./fixtures";

/** Erweiterung Paket 1: Check-in-Cockpit, Trainingsstatistik, Autoregulation (synthetische Daten). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p1-coach");
  const anna = await clientFor(orgId, memberId, "Anna", "Analyse");
  const ben = await clientFor(orgId, memberId, "Ben", "Beispiel");
  const prog = await individualProgram(orgId, anna.id);
  // Doppelte Progression: letzte Einheit 3 × 10 bei 60 kg → Vorschlag 62,5 kg
  await loggedSessions(orgId, anna.id, prog.exerciseId, prog.exerciseName, [
    { offset: -20, sets: [[55, 8], [55, 8], [55, 8]] },
    { offset: -13, sets: [[57.5, 9], [57.5, 9], [57.5, 8]] },
    { offset: -6, sets: [[60, 9], [60, 9], [60, 9]] },
    { offset: -2, sets: [[60, 10], [60, 10], [60, 10]] },
  ]);
  const annaCheckin = await submittedCheckin(orgId, anna.id, -1, 72.4);
  await submittedCheckin(orgId, anna.id, -8, 73.1);
  await submittedCheckin(orgId, ben.id, -3, 88, { call: true });
  return { coach, orgId, anna, ben, prog, annaCheckin };
}

test.beforeAll(async () => { ctx = await setup(); });

test("Check-in-Cockpit: Sortierung nach Dringlichkeit, Kundendaten, nächster Check-in", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/check-ins");
  const inbox = page.getByTestId("checkin-inbox");
  // Gesprächswunsch zuerst
  await expect(inbox.getByRole("link").first()).toContainText("Ben Beispiel");
  await page.getByRole("link", { name: "Fälligkeit" }).click();
  await expect(inbox.getByRole("link").first()).toContainText("Anna Analyse");
  await inbox.getByRole("link").first().click();
  const cockpit = page.getByTestId("checkin-cockpit");
  await expect(cockpit).toBeVisible();
  await expect(cockpit.getByText("Trainingsleistung")).toBeVisible();
  await expect(cockpit.getByText("Gewichtsverlauf")).toBeVisible();
  await expect(cockpit.getByRole("link", { name: /Trainingsplan bearbeiten/ })).toBeVisible();
  await expect(page.getByTestId("checkin-answers").getByText("73,1 kg")).toBeVisible();
  const before = page.url();
  await page.getByRole("link", { name: /Nächster Check-in/ }).click();
  await expect(page).not.toHaveURL(before);
  await expect(page.getByTestId("checkin-cockpit")).toBeVisible();
});

test("Trainingsanalyse: Statistik, Übungshistorie, Blockvergleich, CSV", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto(`/app/kunden/${ctx.anna.id}/training-analyse`);
  await expect(page.getByRole("heading", { name: /Trainingsanalyse · Anna Analyse/ })).toBeVisible();
  await expect(page.getByText("Sätze und Volumen je Muskelgruppe")).toBeVisible();
  await expect(page.getByText("Rekorde im Zeitraum")).toBeVisible();
  await page.getByRole("link", { name: "Verlauf" }).first().click();
  await expect(page.getByText("Geschätztes 1RM je Einheit")).toBeVisible();
  await expect(page.getByRole("cell", { name: "60×10, 60×10, 60×10" })).toBeVisible();
  await page.getByRole("link", { name: "Blockvergleich" }).click();
  await expect(page.getByText("Block A").first()).toBeVisible();
  const csv = await page.request.get(`/app/kunden/${ctx.anna.id}/training-analyse/export?zeitraum=90`);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("e1rm_epley");
});

test("Autoregulation: Vorschlag prüfen, in den Entwurf übernehmen, protokolliert", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto(`/app/kunden/${ctx.anna.id}/training-analyse?tab=autoregulation`);
  const list = page.getByTestId("autoreg-list");
  await expect(list.getByText("Gewicht erhöhen").first()).toBeVisible();
  await expect(list.getByLabel("Gewicht (kg)").first()).toHaveValue("62.5");
  // Zu große Erhöhung wird abgelehnt
  await list.getByLabel("Gewicht (kg)").first().fill("80");
  await list.getByRole("button", { name: "In Planentwurf übernehmen" }).first().click();
  await expect(page.getByText("Die Erhöhung ist zu groß")).toBeVisible();
  await list.getByLabel("Gewicht (kg)").first().fill("62.5");
  await list.getByRole("button", { name: "In Planentwurf übernehmen" }).first().click();
  await expect(page.getByText("Übernommen in den Planentwurf").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Entwurf prüfen und veröffentlichen")).toBeVisible();
  await expect(page.getByText("Übernommen", { exact: true }).first()).toBeVisible();
});
