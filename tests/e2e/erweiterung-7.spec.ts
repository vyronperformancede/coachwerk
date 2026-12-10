import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 7a: Personal-Training-Live-Modus (Partnertraining, offline, Abschluss). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p7-coach");
  const anna = await clientFor(orgId, memberId, "Anna", "Athletin");
  const ben = await clientFor(orgId, memberId, "Ben", "Partner");
  return { coach, orgId, anna, ben, liveId: "" };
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

async function addExercise(page: Page, name: string, label: RegExp) {
  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Übung suchen …").fill(name);
  await dialog.getByRole("button", { name: label }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
}

test("Partnertraining live dokumentieren, offline weiterarbeiten und abschließen", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.getByRole("link", { name: "Live-Training" }).first().click();
  await expect(page).toHaveURL(/\/app\/live$/);
  await page.getByRole("button", { name: "Einheit starten" }).click();
  await expect(page.getByText("Bitte 1 bis 10 Athleten auswählen.")).toBeVisible();
  const athletes = page.getByTestId("live-athletes");
  await athletes.getByLabel("Anna Athletin").check();
  await athletes.getByLabel("Ben Partner").check();
  await page.getByLabel("Titel").fill("Partnertraining Test");
  await page.getByRole("button", { name: "Einheit starten" }).click();
  await expect(page).toHaveURL(/\/app\/live\/[0-9a-f-]{36}$/);
  ctx.liveId = page.url().split("/").pop()!;

  // Anna: Kniebeuge, zwei Sätze
  await expect(page.getByRole("tab", { name: /Anna Athletin/ })).toHaveAttribute("aria-selected", "true");
  await addExercise(page, "Kniebeuge", /^Kniebeuge \(Langhantel\)/);
  await page.getByLabel("Gewicht Kniebeuge (Langhantel) Satz 1").fill("80");
  await page.getByLabel("Wiederholungen Kniebeuge (Langhantel) Satz 1").fill("5");
  await page.getByLabel("Kniebeuge (Langhantel) Satz 1 erledigt").click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Satz hinzufügen" }).click();
  await expect(page.getByLabel("Gewicht Kniebeuge (Langhantel) Satz 2")).toHaveValue("80");
  await page.getByLabel("Kniebeuge (Langhantel) Satz 2 erledigt").click();
  await expect(page.getByText(/· Gespeichert$/)).toBeVisible({ timeout: 10_000 });

  // Ben offline
  await page.getByRole("tab", { name: /Ben Partner/ }).click();
  await addExercise(page, "Kniebeuge", /^Kniebeuge \(Langhantel\)/);
  await context.setOffline(true);
  await page.getByLabel("Gewicht Kniebeuge (Langhantel) Satz 1").fill("60");
  await page.getByLabel("Wiederholungen Kniebeuge (Langhantel) Satz 1").fill("8");
  await page.getByLabel("Kniebeuge (Langhantel) Satz 1 erledigt").click();
  await expect(page.getByText(/Offline – wird später übertragen/)).toBeVisible();
  await page.getByLabel("Notizen zu Ben Partner").fill("Knie stabil halten");
  await context.setOffline(false);
  await expect(page.getByText(/· Gespeichert$/)).toBeVisible({ timeout: 15_000 });

  const { data: sessions } = await service().from("workout_sessions").select("id, client_id, notes, logged_by, workout_sets(weight_kg, reps, completed)").eq("live_session_id", ctx.liveId);
  const ben = sessions!.find((s) => s.client_id === ctx.ben.id)!;
  expect(ben.notes).toBe("Knie stabil halten");
  expect(ben.workout_sets).toEqual([{ weight_kg: 60, reps: 8, completed: true }]);
  expect(sessions!.find((s) => s.client_id === ctx.anna.id)!.workout_sets).toHaveLength(2);

  await page.getByRole("button", { name: "Einheit abschließen" }).click();
  await page.getByRole("button", { name: "Ja", exact: true }).click();
  await expect(page.getByTestId("live-summary")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("live-summary")).toContainText("2 Sätze · 10 Wiederholungen · 800 kg Volumen");
  const { data: done } = await service().from("workout_sessions").select("status").eq("live_session_id", ctx.liveId);
  expect(done!.map((d) => d.status)).toEqual(["completed", "completed"]);
  // Erscheint in der persönlichen Historie und den Rekorden des Athleten
  const { data: prs } = await service().from("personal_records").select("kind").eq("client_id", ctx.anna.id);
  expect(prs!.length).toBeGreaterThan(0);
});

test("Barrierefreiheit und Responsivität (inkl. Tablet)", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await checkPage(page, "/app/live");
  // Laufende Einheit für die Tracker-Ansicht
  const { data: s } = await service().from("live_sessions").insert({ organization_id: ctx.orgId, coach_user_id: ctx.coach.id, title: "Ansicht" }).select("id").single();
  await service().from("workout_sessions").insert({ organization_id: ctx.orgId, client_id: ctx.anna.id, live_session_id: s!.id, title: "Ansicht", status: "in_progress" });
  await checkPage(page, `/app/live/${s!.id}`);
  await page.setViewportSize({ width: 820, height: 1180 });
  await checkPage(page, `/app/live/${s!.id}`);
  if (ctx.liveId) await checkPage(page, `/app/live/${ctx.liveId}`);
});
