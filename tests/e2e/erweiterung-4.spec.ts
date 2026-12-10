import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { clientFor, coachWithOrg, isoDay, login, service } from "./fixtures";

/** Erweiterung Paket 4: Gruppen-Coaching, Community, Challenges (synthetische Daten). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p4-coach");
  const mia = await clientFor(orgId, memberId, "Mia", "Muster");
  const noah = await clientFor(orgId, memberId, "Noah", "Neumann");
  const groupId = randomUUID();
  await service().from("client_groups").insert({ id: groupId, organization_id: orgId, name: "Morgenlauf" });
  await service().from("client_group_members").insert([
    { group_id: groupId, client_id: mia.id, organization_id: orgId },
    { group_id: groupId, client_id: noah.id, organization_id: orgId },
  ]);
  return { coach, orgId, mia, noah, groupId };
}
test.beforeAll(async () => { ctx = await setup(); });

test("Coach: Gruppe, Termin, Community-Bereich, Challenge", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  await login(page, ctx.coach.email, ctx.coach.password);

  await page.goto("/app/kunden/gruppen");
  await page.getByRole("link", { name: "Morgenlauf" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/gruppen/${ctx.groupId}`));
  await page.getByLabel(/Gruppe für Mitglieder sichtbar machen/).check();
  await page.getByLabel(/^Beschreibung/).fill("Jeden Dienstag 7 Uhr");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Gespeichert.", { exact: true })).toBeVisible();

  await page.getByText("Neuer Termin").click();
  await page.getByLabel("Titel").fill("Intervall-Lauf");
  await page.getByLabel("Datum").fill(isoDay(2));
  await page.getByRole("button", { name: "Termin anlegen" }).click();
  await expect(page.getByText("Termin angelegt.")).toBeVisible();

  await page.getByLabel("Aufgabe", { exact: true }).fill("Laufschuhe prüfen");
  await page.getByRole("button", { name: "Aufgabe senden" }).click();
  await expect(page.getByText("Erledigt für 2 Mitglieder.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mia Muster" })).toBeVisible();

  // Community: Regeln, Bereich, Beitrag
  await page.goto("/app/community");
  await expect(page.getByText(/Lege zuerst Community-Regeln fest/)).toBeVisible();
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Regeln gespeichert.")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Allgemein");
  await page.getByRole("button", { name: "Bereich anlegen" }).click();
  await expect(page.getByText("Bereich angelegt.")).toBeVisible();
  await page.getByRole("link", { name: /Allgemein/ }).click();
  await page.getByLabel("Neuer Beitrag").fill("Willkommen in der Community!");
  await page.getByLabel("Oben anheften").check();
  await page.getByText("Umfrage hinzufügen").click();
  await page.getByLabel(/^Frage/).fill("Welcher Lauftag passt?");
  await page.getByLabel("Antwortmöglichkeiten").fill("Dienstag\nDonnerstag");
  await page.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.getByText("Willkommen in der Community!", { exact: true })).toBeVisible();
  await expect(page.getByText("Angeheftet")).toBeVisible();
  await expect(page.getByTestId("poll")).toContainText("Welcher Lauftag passt?");

  // Challenge: riskante Inhalte werden abgelehnt
  await page.goto("/app/challenges");
  await page.getByLabel("Titel").fill("Wer verliert die meisten Kilo – Abnehm-Challenge");
  await page.getByLabel("Ende").fill(isoDay(14));
  await page.getByRole("button", { name: "Challenge anlegen" }).click();
  await expect(page.getByText(/Diese Challenge ist nicht erlaubt/).first()).toBeVisible();
  await page.getByLabel("Titel").fill("30 Trainings im Monat");
  await page.getByLabel("Ende").fill(isoDay(14));
  await page.getByRole("button", { name: "Challenge anlegen" }).click();
  await expect(page).toHaveURL(/\/app\/challenges\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Challenge starten" }).click();
  await expect(page.getByText("Läuft")).toBeVisible();
});

test("Kunde: Gruppe, Community-Beitritt, Challenge mit Alias", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  await login(page, ctx.mia.user.email, ctx.mia.user.password);

  await page.goto("/kunde/gruppen");
  await expect(page.getByText("Morgenlauf")).toBeVisible();
  await expect(page.getByText("2 Teilnehmende")).toBeVisible();
  await expect(page.getByText("Intervall-Lauf")).toBeVisible();
  await expect(page.getByText("Noah")).toHaveCount(0);

  await page.goto("/kunde/community");
  await page.getByLabel("Anzeigename").fill("Mia M.");
  await page.getByLabel(/Community-Regeln gelesen/).check();
  await page.getByRole("button", { name: "Beitreten" }).click();
  await page.getByRole("link", { name: /Allgemein/ }).click();
  await expect(page.getByText("Willkommen in der Community!", { exact: true })).toBeVisible();
  await page.getByLabel("Dein Kommentar").fill("Danke!");
  await page.getByRole("button", { name: "Kommentieren" }).click();
  await expect(page.getByText("Danke!", { exact: true })).toBeVisible();
  await page.getByTestId("poll").getByRole("button", { name: /Donnerstag/ }).click();
  await expect(page.getByTestId("poll")).toContainText("1 Stimmen");
  await expect(page.getByTestId("poll").getByRole("button", { name: /Donnerstag/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Stark/ }).click();
  await expect(page.getByRole("button", { name: /^Stark/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Neuer Beitrag").fill("Heute 5 km geschafft");
  await page.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.getByText("Heute 5 km geschafft")).toBeVisible();
  await expect(page.getByText("Mia M.").first()).toBeVisible();

  await page.goto("/kunde/challenges");
  await page.getByRole("link", { name: /30 Trainings im Monat/ }).click();
  await page.getByLabel("Anzeigename").fill("Blitz");
  await page.getByRole("button", { name: "Teilnehmen" }).click();
  await expect(page.getByText("Mein Fortschritt")).toBeVisible();
  await expect(page.getByText(/Blitz \(du\)/)).toBeVisible();
});

async function checkPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, path).toBeLessThanOrEqual(1);
}

test("Barrierefreiheit und Responsivität der neuen Seiten", async ({ page }) => {
  test.setTimeout(180_000);
  const { data: space } = await service().from("community_spaces").select("id").eq("organization_id", ctx.orgId).limit(1).maybeSingle();
  const { data: ch } = await service().from("challenges").select("id").eq("organization_id", ctx.orgId).limit(1).maybeSingle();
  await login(page, ctx.coach.email, ctx.coach.password);
  const coachPaths = [`/app/gruppen/${ctx.groupId}`, "/app/community", "/app/challenges"];
  if (space) coachPaths.push(`/app/community/${space.id}`);
  if (ch) coachPaths.push(`/app/challenges/${ch.id}`);
  for (const path of coachPaths) await checkPage(page, path);
  await page.context().clearCookies();
  await login(page, ctx.mia.user.email, ctx.mia.user.password);
  const clientPaths = ["/kunde/gruppen", "/kunde/community", "/kunde/challenges"];
  if (space) clientPaths.push(`/kunde/community/${space.id}`);
  if (ch) clientPaths.push(`/kunde/challenges/${ch.id}`);
  for (const path of clientPaths) await checkPage(page, path);
});
