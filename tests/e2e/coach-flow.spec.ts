import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { latestLinkFor } from "./mailpit";

/**
 * Kernablauf mit synthetischen Daten:
 * Coach registriert sich → E-Mail-Bestätigung → Organisation anlegen →
 * Kunde anlegen → Notizen/Aufgabe → Einladung → Kunde registriert sich und nimmt an.
 */
test.describe.configure({ mode: "serial" });

const id = randomUUID().slice(0, 8);
const coachEmail = `coach-${id}@test.coachwerk.invalid`;
const clientEmail = `kunde-${id}@test.coachwerk.invalid`;
const password = `Sicher!${id}Pass`;
let inviteLink = "";

test("Coach-Registrierung, Verifizierung und Onboarding", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Registrierung nur einmal ausführen");
  await page.goto("/registrieren");
  await page.getByLabel("Vor- und Nachname").fill("Testcoach Synthetisch");
  await page.getByLabel("E-Mail-Adresse").fill(coachEmail);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByLabel("Passwort wiederholen").fill(password);
  await page.getByLabel("Ich bestätige, dass ich volljährig bin.").check();
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await expect(page.getByText("Bitte bestätige deine E-Mail-Adresse")).toBeVisible();

  // Vor der Bestätigung ist kein Login möglich
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(coachEmail);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page.getByText("Bitte bestätige zuerst deine E-Mail-Adresse.")).toBeVisible();

  const link = await latestLinkFor(coachEmail);
  await page.goto(link);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Name deines Coaching-Unternehmens").fill(`Testcoaching ${id}`);
  await expect(page.getByLabel("Kurzbezeichnung (für Links)")).toHaveValue(`testcoaching-${id}`);
  await page.getByText("Online-Coaching").click();
  await page.getByRole("button", { name: "Arbeitsbereich erstellen" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Hallo Testcoach" })).toBeVisible();
});

test("Kunde anlegen, Notiz, Aufgabe und Einladung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(coachEmail);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/kunden/neu");
  await page.getByLabel("Vorname").fill("Erika");
  await page.getByLabel("Nachname").fill("Beispiel");
  await page.getByLabel(/^E-Mail/).fill(clientEmail);
  await page.getByLabel(/^Tags/).fill("Muskelaufbau, Online");
  await page.getByRole("button", { name: "Anlegen" }).click();
  await expect(page.getByText("Kunde angelegt.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Erika Beispiel" })).toBeVisible();

  await page.getByLabel("Notiz hinzufügen").fill("Interne Beobachtung");
  await page.getByRole("button", { name: "Notiz hinzufügen" }).click();
  await expect(page.getByText("Interne Beobachtung")).toBeVisible();

  await page.getByLabel("Notiz hinzufügen").fill("Willkommen im Coaching!");
  await page.getByLabel("Für Kunden sichtbar").check();
  await page.getByRole("button", { name: "Notiz hinzufügen" }).click();
  await expect(page.getByText("Willkommen im Coaching!")).toBeVisible();

  await page.getByPlaceholder("Neue Aufgabe").fill("Ersten Check-in ausfüllen");
  await page.locator('select[name="audience"]').selectOption("client");
  await page.getByRole("button", { name: "Anlegen" }).click();
  await expect(page.getByText("Ersten Check-in ausfüllen")).toBeVisible();

  await page.getByRole("button", { name: "Zur App einladen" }).click();
  const linkInput = page.getByLabel("Einladungslink");
  await expect(linkInput).toBeVisible();
  inviteLink = await linkInput.inputValue();
  expect(inviteLink).toContain("/einladung/");

  await page.goto("/app/kunden?q=Erika");
  await expect(page.getByRole("link", { name: /Erika Beispiel/ })).toBeVisible();
});

test("Kunde nimmt Einladung an und sieht nur Freigegebenes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto(inviteLink);
  await expect(page.getByRole("heading", { name: /Einladung zu Testcoaching/ })).toBeVisible();
  await page.getByRole("link", { name: "Jetzt registrieren" }).click();
  await page.getByLabel("Vor- und Nachname").fill("Erika Beispiel");
  await page.getByLabel("E-Mail-Adresse").fill(clientEmail);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByLabel("Passwort wiederholen").fill(password);
  await page.getByLabel("Ich bestätige, dass ich volljährig bin.").check();
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: "Konto erstellen" }).click();
  await expect(page.getByText("Bitte bestätige deine E-Mail-Adresse")).toBeVisible();

  await page.goto(await latestLinkFor(clientEmail));
  await expect(page).toHaveURL(/\/einladung\//);
  await page.getByLabel("Ich bestätige, dass ich volljährig bin.").check();
  await page.getByRole("button", { name: "Einladung annehmen" }).click();
  await expect(page).toHaveURL(/\/kunde$/);
  await expect(page.getByText("Willkommen im Coaching!")).toBeVisible();
  await expect(page.getByText("Interne Beobachtung")).toHaveCount(0);
  await expect(page.getByText("Ersten Check-in ausfüllen")).toBeVisible();

  // Aufgabe abhaken
  await page.getByRole("button", { name: "Erledigt" }).click();
  await expect(page.getByRole("button", { name: "Wieder öffnen" })).toBeVisible();

  // Kein Zugriff auf den Coach-Bereich
  await page.goto("/app/kunden");
  await expect(page).toHaveURL(/\/kunde$/);
});

test("Geschützte Bereiche erfordern Anmeldung", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp/);
  const res = await page.request.get("/api/me/export");
  expect(res.status()).toBe(401);
});

test("Öffentliche Startseite ist mobil nutzbar", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dein Coaching. Dein System.");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
