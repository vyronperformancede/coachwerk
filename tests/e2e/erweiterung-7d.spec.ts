import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHash, randomBytes } from "node:crypto";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 7d: Standorte, Gruppenstunden mit Warteliste, QR-Check-in. */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p7d-coach");
  const anna = await clientFor(orgId, memberId, "Anna", "Aktiv");
  const ben = await clientFor(orgId, memberId, "Ben", "Wartend");
  return { coach, orgId, anna, ben, classId: "" };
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

/** "YYYY-MM-DDTHH:mm" in Europe/Berlin, n Minuten ab jetzt. */
function berlinLocal(minutes: number) {
  const d = new Date(Date.now() + minutes * 60_000);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

test("Coach legt Standort, Raum und Gruppenstunde an", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.getByRole("link", { name: "Studio & Check-in" }).first().click();
  await expect(page.getByText("Noch keine Standorte")).toBeVisible();
  await page.getByRole("link", { name: "Standort anlegen" }).click();
  await page.getByLabel("Name").fill("Studio Mitte");
  await page.getByLabel("Adresse").fill("Hauptstraße 1");
  await page.getByRole("button", { name: "Standort anlegen" }).click();
  await expect(page.getByRole("heading", { name: "Studio Mitte" })).toBeVisible();
  await page.getByLabel("Raumname").fill("Kursraum 1");
  await page.getByLabel("Teilnehmerlimit").fill("10");
  await page.getByRole("button", { name: "Raum hinzufügen" }).click();
  await expect(page.getByText("Kursraum 1 · 10 Plätze")).toBeVisible();
  await checkPage(page, "/app/studio/standorte");

  await page.goto("/app/studio");
  await page.getByLabel("Titel").fill("Functional Training");
  await page.getByLabel("Raum").selectOption({ label: "Studio Mitte · Kursraum 1 (10)" });
  await page.getByLabel("Beginn").fill(berlinLocal(30));
  await page.getByLabel("Teilnehmerlimit").fill("1");
  await page.getByLabel("Stornofrist in Stunden").fill("0");
  await page.getByLabel("Wöchentlich wiederholen (Anzahl Wochen)").fill("3");
  await page.getByRole("button", { name: "Stunde anlegen" }).click();
  await expect(page.getByText("3 Stunden angelegt.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("studio-schedule").getByText("Functional Training")).toHaveCount(2);
  const { data } = await service().from("studio_classes").select("id").eq("organization_id", ctx.orgId).order("starts_at").limit(1).single();
  ctx.classId = data!.id;
  await checkPage(page, "/app/studio");
});

test("Kunden buchen: Limit, Warteliste, Storno mit Nachrücken", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  const a = await (await browser.newContext()).newPage();
  await login(a, ctx.anna.user.email, ctx.anna.user.password);
  await a.goto("/kunde/studio");
  const rowA = a.getByTestId("client-schedule").locator("li").first();
  await rowA.getByRole("button", { name: "Buchen" }).click();
  await expect(a.getByText("Gebucht.").first()).toBeVisible();

  const b = await (await browser.newContext()).newPage();
  await login(b, ctx.ben.user.email, ctx.ben.user.password);
  await b.goto("/kunde/studio");
  const rowB = b.getByTestId("client-schedule").locator("li").first();
  await rowB.getByRole("button", { name: "Auf Warteliste" }).click();
  await expect(b.getByText("Du stehst auf der Warteliste")).toBeVisible();

  await a.reload();
  await a.getByTestId("client-schedule").locator("li").first().getByRole("button", { name: "Stornieren" }).click();
  await expect(a.getByText("Buchung storniert.")).toBeVisible();
  const { data } = await service().from("class_bookings").select("status").eq("class_id", ctx.classId).eq("client_id", ctx.ben.id).single();
  expect(data!.status).toBe("booked");

  // QR-Code wird angezeigt (Einmal-Token mit Countdown)
  await b.reload();
  await b.getByRole("button", { name: "Code anzeigen" }).click();
  await expect(b.getByTestId("checkin-qr")).toBeVisible();
  await expect(b.getByRole("timer")).toContainText("Sekunden gültig");
  await checkPage(b, "/kunde/studio");
});

test("Check-in per Scanner-Eingabe: Stunde, Einmal-Nutzung, Anwesenheit", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  const token = randomBytes(24).toString("base64url");
  const { error } = await ctx.ben.user.client.rpc("create_checkin_token", { p_org: ctx.orgId, p_hash: createHash("sha256").update(token).digest("hex") });
  expect(error).toBeNull();
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto(`/app/studio/${ctx.classId}`);
  await page.getByRole("link", { name: "Check-in für diese Stunde" }).click();
  await expect(page.getByLabel("Stunde")).not.toHaveValue("");
  await page.getByLabel("Code (Handscanner)").fill(`VYRON-CI:${token}`);
  await page.getByRole("button", { name: "Einchecken" }).click();
  await expect(page.getByTestId("checkin-result")).toContainText("Ben Wartend ist für die Stunde eingecheckt.");
  await page.getByLabel("Code (Handscanner)").fill(`VYRON-CI:${token}`);
  await page.getByRole("button", { name: "Einchecken" }).click();
  await expect(page.getByTestId("checkin-result")).toContainText("Dieser Code wurde bereits verwendet.");
  await checkPage(page, "/app/studio/scanner");
  await page.goto(`/app/studio/${ctx.classId}`);
  await expect(page.getByTestId("class-participants")).toContainText("Anwesend");
});

test("Studio-Seite auf Mobil und Tablet", async ({ page }, info) => {
  test.skip(info.project.name === "desktop");
  await login(page, ctx.anna.user.email, ctx.anna.user.password);
  await checkPage(page, "/kunde/studio");
});
