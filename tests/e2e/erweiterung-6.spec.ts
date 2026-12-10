import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 6a: Ablauf-Editor für Automatisierungen mit Bedingungen, Wartezeit, Verzweigung und Testmodus. */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p6-coach");
  const mia = await clientFor(orgId, memberId, "Mia", "Muster");
  await service().from("clients").update({ tags: ["VIP"] }).eq("id", mia.id);
  return { coach, orgId, mia, autoId: "" };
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

test("Mehrstufige Automatisierung im Editor bauen und im Testmodus prüfen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/automatisierungen/neu");
  await page.getByLabel("Name").fill("Willkommen VIP");
  await page.getByLabel("Auslöser").selectOption("client_joined");

  const conds = page.getByTestId("flow-conditions");
  await conds.getByRole("button", { name: "Bedingung hinzufügen" }).click();
  await conds.getByLabel("Bedingung").selectOption("client_tag");
  await conds.getByLabel("Wert").fill("vip");

  await page.getByLabel("Neuer Schritt").selectOption("wait");
  await page.getByRole("button", { name: "Schritt hinzufügen" }).click();
  const wait = page.getByTestId("flow-step").nth(1);
  await wait.getByLabel("Einheit").selectOption("days");
  await wait.getByLabel("Warten für").fill("2");

  await page.getByLabel("Neuer Schritt").selectOption("create_task");
  await page.getByRole("button", { name: "Schritt hinzufügen" }).click();
  const task = page.getByTestId("flow-step").nth(2);
  await task.getByLabel("Aufgabentitel").fill("{vorname} anrufen");
  await task.getByLabel(/Nur ausführen, wenn/).check();
  await task.getByLabel("Wert").selectOption("false");

  await page.getByRole("button", { name: "Schritt 3 nach oben" }).click();
  await page.getByRole("button", { name: "Schritt 2 nach unten" }).click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/\/app\/automatisierungen\/[0-9a-f-]{36}\?gespeichert=1/);
  ctx.autoId = page.url().match(/automatisierungen\/([0-9a-f-]{36})/)![1];
  const { data } = await service().from("automations").select("actions, conditions").eq("id", ctx.autoId).single();
  expect(data).toEqual({
    conditions: [{ kind: "client_tag", value: "vip" }],
    actions: [{ type: "notify_coach" }, { type: "wait", hours: 48 }, { type: "create_task", title: "{vorname} anrufen", dueDays: 1, when: { kind: "has_account", value: "false" } }],
  });

  await page.getByLabel("Kunde", { exact: true }).selectOption(ctx.mia.id);
  await page.getByRole("button", { name: "Probelauf starten" }).click();
  const preview = page.getByTestId("automation-preview");
  await expect(preview).toContainText("Alle Bedingungen sind erfüllt.");
  await expect(preview).toContainText("Schritt 2 · Warten (2 Tage)");
  await expect(preview.getByRole("listitem").filter({ hasText: "Schritt 3" })).toContainText("Bedingung nicht erfüllt");
  expect((await service().from("automation_runs").select("id").eq("automation_id", ctx.autoId)).data).toEqual([]);
});

test("Barrierefreiheit und Responsivität der neuen Seiten", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  const paths = ["/app/automatisierungen/neu"];
  if (ctx.autoId) paths.push(`/app/automatisierungen/${ctx.autoId}?probelauf=${ctx.mia.id}`);
  for (const p of paths) await checkPage(page, p);
});
