import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 7c: Kurse und On-Demand-Programme (Aufbau, Lernen, Quiz, Kauf über Zahlungen). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p7c-coach");
  await service().from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["payments"] });
  const lea = await clientFor(orgId, memberId, "Lea", "Lernend");
  return { coach, orgId, lea, courseId: "", paidId: "" };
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

test("Coach baut einen Kurs mit Lektion, Quiz und Voraussetzung und veröffentlicht ihn", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.getByRole("link", { name: "Kurse & Programme" }).first().click();
  await expect(page).toHaveURL(/\/app\/kurse$/);
  await page.getByLabel("Titel").fill("Grundlagen der Kniebeuge");
  await page.getByRole("button", { name: "Kurs anlegen" }).click();
  await expect(page).toHaveURL(/\/app\/kurse\/[0-9a-f-]{36}$/);
  ctx.courseId = page.url().split("/").pop()!;
  await expect(page.getByRole("heading", { name: "Kapitel 1" })).toBeVisible();

  // Veröffentlichen ohne Lektion schlägt fehl
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Zum Veröffentlichen braucht der Kurs mindestens eine Lektion.")).toBeVisible();

  await page.getByRole("link", { name: "Lektion hinzufügen" }).click();
  await page.getByLabel("Titel der Lektion").fill("Technik");
  await page.getByLabel("Text").fill("Füße schulterbreit, Rücken gerade.");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/kurse/${ctx.courseId}$`));

  await page.getByRole("link", { name: "Lektion hinzufügen" }).click();
  await page.getByLabel("Titel der Lektion").fill("Wissenstest");
  await page.getByLabel("Voraussetzung").selectOption({ label: "Technik" });
  await page.getByLabel("Quiz").fill("Wie stehen die Füße?\n- eng\n* schulterbreit");
  await page.getByLabel("Bestehensgrenze in Prozent").fill("100");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/kurse/${ctx.courseId}$`));
  await expect(page.getByRole("link", { name: "Wissenstest" })).toBeVisible();

  await page.getByLabel("Kurzbeschreibung").fill("Sicher und sauber beugen.");
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Speichern" }).first().click();
  await expect(page.getByText("Gespeichert.").first()).toBeVisible();
  await checkPage(page, `/app/kurse/${ctx.courseId}`);
  await checkPage(page, "/app/kurse");
});

test("Kunde schreibt sich ein, lernt, besteht das Quiz und erhält die Abschlussbestätigung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.lea.user.email, ctx.lea.user.password);
  await page.goto("/kunde/kurse");
  await page.getByLabel("Kurse durchsuchen").fill("Kniebeuge");
  await page.getByRole("button", { name: "Suchen" }).click();
  await page.getByRole("link", { name: /Grundlagen der Kniebeuge/ }).click();
  await expect(page.getByLabel("Gesperrt")).toHaveCount(2);
  await page.getByRole("button", { name: "Kostenlos starten" }).click();
  await page.getByRole("link", { name: "Kurs starten" }).click();
  await expect(page.getByText("Füße schulterbreit, Rücken gerade.")).toBeVisible();
  await page.getByRole("button", { name: "Als erledigt markieren" }).click();
  await expect(page.getByRole("heading", { name: "Wissenstest" })).toBeVisible();
  await page.getByLabel("eng").check();
  await page.getByRole("button", { name: "Antworten prüfen" }).click();
  await expect(page.getByText("Noch nicht bestanden (0 %). Falsch: Frage 1.")).toBeVisible();
  await page.getByLabel("eng").uncheck();
  await page.getByLabel("schulterbreit").check();
  await page.getByRole("button", { name: "Antworten prüfen" }).click();
  await expect(page.getByText("Bestanden mit 100 %.")).toBeVisible();
  await page.goto(`/kunde/kurse/${ctx.courseId}`);
  await expect(page.getByText("2 von 2 Lektionen erledigt (100 %)")).toBeVisible();
  await page.getByRole("link", { name: "Abschlussbestätigung ansehen" }).click();
  await expect(page.getByText(/Lea Lernend hat den Kurs „Grundlagen der Kniebeuge“/)).toBeVisible();
  await checkPage(page, `/kunde/kurse/${ctx.courseId}`);
  await checkPage(page, "/kunde/kurse");
});

test("kostenpflichtiges Programm: Kaufanfrage, Zahlung verbuchen, automatische Freischaltung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  const db = service();
  ctx.paidId = crypto.randomUUID();
  const mod = crypto.randomUUID();
  await db.from("courses").insert({ id: ctx.paidId, organization_id: ctx.orgId, title: "12-Wochen-Kraftprogramm", kind: "program", access: "paid", price_cents: 4900 });
  await db.from("course_modules").insert({ id: mod, course_id: ctx.paidId, organization_id: ctx.orgId, title: "Woche 1" });
  await db.from("course_lessons").insert({ course_id: ctx.paidId, module_id: mod, organization_id: ctx.orgId, title: "Einheit A", body: "3 x 5 Kniebeugen" });
  await db.from("courses").update({ status: "published" }).eq("id", ctx.paidId);

  await login(page, ctx.lea.user.email, ctx.lea.user.password);
  await page.goto(`/kunde/kurse/${ctx.paidId}`);
  await page.getByRole("button", { name: /Kaufen \(49,00\s€ einmalig\)/ }).click();
  await expect(page).toHaveURL(/\/kunde\/zahlungen\?kurs=angefragt/);
  await expect(page.getByText("Kaufanfrage gespeichert.")).toBeVisible();
  const { data: pay } = await db.from("coaching_payments").select("id, amount_cents, status").eq("course_id", ctx.paidId).single();
  expect(pay).toMatchObject({ amount_cents: 4900, status: "open" });
  await page.goto(`/kunde/kurse/${ctx.paidId}`);
  await expect(page.getByRole("button", { name: "Zur offenen Zahlung" })).toBeVisible();

  // Coach verbucht die Überweisung → Zugang wird automatisch freigeschaltet
  const { error } = await ctx.coach.client.rpc("record_payment", { p_payment: pay!.id, p_method: "bank_transfer" });
  expect(error).toBeNull();
  await page.reload();
  await page.getByRole("link", { name: "Kurs starten" }).click();
  await expect(page.getByText("3 x 5 Kniebeugen")).toBeVisible();
});

test("Kursbibliothek auf Mobil und Tablet", async ({ page }, info) => {
  test.skip(info.project.name === "desktop");
  await login(page, ctx.lea.user.email, ctx.lea.user.password);
  await checkPage(page, "/kunde/kurse");
});
