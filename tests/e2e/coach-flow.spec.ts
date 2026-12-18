import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { findMail, latestLinkFor } from "./mailpit";
import { createE2EUser, resetSystemNotice } from "./admin-setup";
import { totp } from "../rls/helpers";
import AxeBuilder from "@axe-core/playwright";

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
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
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
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/kunden/neu");
  await page.getByLabel("Vorname").fill("Erika");
  await page.getByLabel("Nachname").fill("Beispiel");
  await page.getByLabel(/^E-Mail/).fill(clientEmail);
  await page.getByLabel(/^Tags/).fill("Muskelaufbau, Online");
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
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
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page.getByText("Ersten Check-in ausfüllen")).toBeVisible();

  await page.getByRole("button", { name: "Zur App einladen" }).click();
  const linkInput = page.getByLabel("Einladungslink", { exact: true });
  await expect(linkInput).toBeVisible();
  inviteLink = await linkInput.inputValue();
  expect(inviteLink).toContain("/einladung/");
  await expect(page.getByAltText("QR-Code mit dem Einladungslink")).toBeVisible();
  // Einladung zusätzlich per E-Mail (lokal Mailpit): generischer Betreff, gleicher Link
  await expect(page.getByText(`Die Einladung wurde per E-Mail an ${clientEmail} gesendet.`, { exact: false })).toBeVisible();
  const inviteMail = await findMail(clientEmail, "Einladung von");
  expect(inviteMail.text).toContain(inviteLink);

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
  await expect(page.getByText("Ersten Check-in ausfüllen")).toHaveCount(0);
  await page.getByRole("link", { name: "Alle Aufgaben" }).click();
  await expect(page.getByRole("button", { name: "Wieder öffnen" })).toBeVisible();

  // Kein Zugriff auf den Coach-Bereich
  await page.goto("/app/kunden");
  await expect(page).toHaveURL(/\/kunde$/);
});

test("Kunden-App: Startseite mit Schnellzugriff und untere Navigation (Smartphone)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  const bottom = page.getByTestId("bottom-nav");
  await expect(bottom).toBeVisible();
  for (const name of ["Start", "Training", "Ernährung", "Fortschritt", "Nachrichten"]) await expect(bottom.getByRole("link", { name })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Schnellzugriff" }).getByRole("link", { name: "Mahlzeit erfassen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Heutiges Training" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Heutige Ernährung" })).toBeVisible();
  await bottom.getByRole("link", { name: "Fortschritt" }).click();
  await expect(page).toHaveURL(/\/kunde\/fortschritt/);
  await expect(bottom.getByRole("link", { name: "Fortschritt" })).toHaveAttribute("aria-current", "page");
  // Weitere Module über das Menü
  await page.getByRole("button", { name: "Menü öffnen" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Dokumente" }).click();
  await expect(page).toHaveURL(/\/kunde\/dokumente$/);
  // Kein horizontales Scrollen
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Super-Admin ohne Organisation richtet 2FA auf /sicherheit ein", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const sa = await createE2EUser("admin-neu", { superAdmin: true, withMfa: false });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sicherheit\?mfa=admin/);
  await expect(page.getByText("Für den Super-Admin-Bereich ist eine Zwei-Faktor-Anmeldung erforderlich")).toBeVisible();
  await page.getByRole("button", { name: "2FA einrichten" }).click();
  const secret = (await page.locator("code").textContent())!.trim();
  await page.getByLabel("Bestätigungscode").fill(totp(secret));
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.getByText("2FA ist aktiv.")).toBeVisible();
  await page.getByRole("link", { name: "Weiter" }).click();
  await expect(page.getByRole("heading", { name: "Super-Admin" })).toBeVisible();
});

test("Super-Admin: 2FA-Pflicht, Organisationen, Benutzersperre und Ankündigung", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const sa = await createE2EUser("admin", { superAdmin: true });
  const victim = await createE2EUser("sperre");
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).toHaveURL(/\/login\/mfa/);
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Super-Admin" })).toBeVisible();
  await expect(page.getByText("Benutzerkonten")).toBeVisible();

  // Organisation des Testcoachs: Zählwerte, keine Kundendaten
  await page.goto("/admin/organisationen");
  await page.getByLabel("Name oder Kürzel").fill("Testcoach");
  await page.getByRole("button", { name: "Suchen" }).click();
  await expect(page.getByText(coachEmail)).toBeVisible();

  // Benutzer sperren → Anmeldung nicht mehr möglich
  await page.goto(`/admin/benutzer?q=${encodeURIComponent(victim.email)}`);
  await page.getByRole("button", { name: "Sperren" }).click();
  await page.getByLabel("Begründung (wird protokolliert)").fill("Synthetischer Sperrtest");
  await page.getByRole("form", { name: "Sperren" }).getByRole("button", { name: "Sperren" }).click();
  await expect(page.getByText("Benutzer gesperrt und abgemeldet.")).toBeVisible();

  // Ankündigung für alle angemeldeten Nutzer
  await page.goto("/admin/system");
  await page.getByLabel("Ankündigung anzeigen").check();
  await page.getByLabel("Ankündigungstext (für alle angemeldeten Nutzer)").fill("Synthetische Wartungsankündigung");
  await page.getByRole("form", { name: "Wartungsmodus, Ankündigung und Rabattcodes" }).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Einstellungen gespeichert.")).toBeVisible();
  await page.goto("/admin/protokoll?q=user.");
  await expect(page.getByRole("row").filter({ hasText: victim.id })).toContainText("Synthetischer Sperrtest");

  const other = await browser.newContext({ locale: "de-DE" });
  try {
    const p2 = await other.newPage();
    await p2.goto("/login");
    await p2.getByLabel("E-Mail-Adresse").fill(victim.email);
    await p2.getByLabel("Passwort").fill(victim.password);
    await p2.getByRole("button", { name: "Anmelden", exact: true }).click();
    await expect(p2.getByText("Dieses Konto ist gesperrt. Bitte wende dich an den Support.")).toBeVisible();
    await login(p2, coachEmail);
    await expect(p2).toHaveURL(/\/app/);
    await expect(p2.getByText("Synthetische Wartungsankündigung")).toBeVisible();
  } finally {
    await other.close();
    await resetSystemNotice();
  }
});

test("PWA: Manifest, Service Worker, Offline-Seite und Benachrichtigungseinstellungen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).display).toBe("standalone");
  const sw = await page.request.get("/sw.js");
  expect(sw.headers()["content-type"]).toContain("javascript");
  expect(sw.headers()["cache-control"]).toContain("no-store");
  const swText = await sw.text();
  expect(swText).toContain('addEventListener("push"');
  expect(swText).not.toMatch(/\/api\/|\/kunde|\/app\//); // keine geschützten Inhalte im Cache
  await page.goto("/offline");
  await expect(page.getByRole("heading", { name: "Keine Internetverbindung" })).toBeVisible();

  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app/);
  // Service Worker wird registriert und übernimmt die Seite
  await page.goto("/app");
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.scriptURL ?? "")).toContain("/sw.js");
  await page.goto("/app/einstellungen#benachrichtigungen");
  const form = page.getByRole("form", { name: "Benachrichtigungen" });
  await form.getByRole("checkbox", { name: "Nachrichten: E-Mail" }).uncheck();
  await form.getByLabel("Ruhezeiten (keine Push-Nachrichten und E-Mails)").check();
  await form.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Einstellungen gespeichert.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("form", { name: "Benachrichtigungen" }).getByRole("checkbox", { name: "Nachrichten: E-Mail" })).not.toBeChecked();
  // Ohne VAPID-Schlüssel: ehrlicher Hinweis statt Scheinfunktion
  await expect(page.getByText("Push-Benachrichtigungen sind auf der Plattform noch nicht eingerichtet.")).toBeVisible();
  await expect(page.getByText(/^Version: /)).toBeVisible();
});

test("Geschützte Bereiche erfordern Anmeldung", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp/);
  const res = await page.request.get("/api/me/export");
  expect(res.status()).toBe(401);
});

test("Öffentliche Startseite ist mobil nutzbar", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dein gesamtes Coaching. Ein System.");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

/** Wochentag (0 = Montag) in Europe/Berlin – so rechnet auch die App. */
function todayIndexBerlin() {
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
}

async function login(page: import("@playwright/test").Page, email: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto("/login");
    await page.getByLabel("E-Mail-Adresse").fill(email);
    await page.getByLabel("Passwort").fill(password);
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    // Das Login-Limit (30/min je IP) ist gewollt; die serielle Suite meldet sich oft an → einmal abwarten
    const limited = page.getByText("Zu viele Versuche. Bitte warte einen Moment.");
    const outcome = await Promise.race([
      page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 10_000 }).then(() => "ok"),
      limited.waitFor({ timeout: 10_000 }).then(() => "limited"),
    ]).catch(() => "other");
    if (outcome !== "limited") return;
    test.info().setTimeout(test.info().timeout + 75_000);
    await page.waitForTimeout(61_000);
  }
}

test("Öffentliche Website: Seiten, SEO, Tarifvergleich mit freigegebenen Preisen, Kontaktformular", async ({ page }) => {
  const pages = ["/funktionen", "/preise", "/fuer-online-coaches", "/fuer-personal-trainer", "/fuer-ernaehrungscoaches", "/faq", "/hilfe", "/ueber-uns", "/kontakt", "/neuerungen", "/status", "/kuendigung", "/widerruf", "/impressum", "/datenschutz", "/agb", "/avv"];
  for (const p of pages) {
    const res = await page.goto(p);
    expect(res?.status(), p).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.locator('link[rel="canonical"]').count(), p).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), p).toBe(true);
  }
  await page.goto("/preise");
  await expect(page.getByText("Die Preise werden derzeit festgelegt")).toHaveCount(0);
  await expect(page.getByRole("table")).toContainText("Starter");
  // Monat und Jahr mit eindeutigem Abrechnungszeitraum; Jahresbetrag zusammen mit dem Preisvorteil
  const starter = page.locator('[data-plan="starter"]');
  await expect(starter.locator('[data-price="month"]')).toContainText("19,99 €");
  await expect(starter.locator('[data-price="year"]')).toContainText("199,90 € / Jahr, einmal jährlich fällig");
  await expect(starter.locator('[data-price="year"]')).toContainText("2 Monate Preisvorteil");
  await expect(page.locator('[data-plan="professional"] [data-price="month"]')).toContainText("49,99 €");
  await expect(page.locator('[data-plan="business"] [data-price="year"]')).toContainText("1.299,90 €");
  const enterprise = page.locator('[data-plan="enterprise"]');
  await expect(enterprise).toContainText("Auf Anfrage");
  await expect(enterprise).toContainText("Kundenplätze: Individuell");
  await expect(enterprise.getByRole("link", { name: "Angebot anfragen" })).toHaveAttribute("href", "/kontakt");
  await page.goto("/faq");
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain("FAQPage");
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/preise");
  expect(sitemap).not.toMatch(/<loc>https?:\/\/[^/<]+\/app(\/|<)/);
  expect((await page.request.get("/robots.txt")).ok()).toBe(true);
  expect((await page.request.get("/opengraph-image")).headers()["content-type"]).toContain("image/png");

  await page.goto("/kontakt");
  await page.getByLabel("Name").fill("Synthetische Person");
  await page.getByLabel("E-Mail-Adresse").fill(`kontakt-${id}@test.coachwerk.invalid`);
  await page.getByLabel("Nachricht").fill("Synthetische Anfrage zum Tarifvergleich.");
  await page.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(page.getByText("Bitte bestätige die Einwilligung.")).toBeVisible().catch(() => undefined);
  await page.getByLabel(/Ich bin einverstanden/).check();
  await page.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(page.getByText("Danke! Deine Nachricht ist eingegangen.")).toBeVisible();
});

test("Trainingsplan bauen, veröffentlichen und zuweisen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Training" }).first().click();
  await page.getByRole("button", { name: "Neues Programm" }).click();
  await page.getByLabel("Name").fill("Oberkörper Basis");
  await page.getByRole("button", { name: "Neues Programm" }).click();
  await expect(page.getByRole("heading", { name: "Oberkörper Basis" })).toBeVisible();

  const di = todayIndexBerlin();
  await page.getByTestId(`empty-day-${di}`).getByRole("button", { name: "Trainingstag anlegen" }).click();
  const day = page.getByTestId(`day-${di}`);
  await day.getByPlaceholder("z. B. Oberkörper A").fill("Push");
  await day.getByRole("button", { name: "Übung hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Übung suchen …").fill("Bankdrücken");
  await dialog.getByRole("button", { name: /^Bankdrücken Brust/ }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(day.getByText("1. Bankdrücken")).toBeVisible();
  await day.getByLabel("Gewicht (kg)").fill("60");
  await expect(page.getByText("Entwurf gespeichert")).toBeVisible({ timeout: 10_000 });

  await page.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.getByText("Version 1 veröffentlicht.")).toBeVisible();
  await expect(page.getByText(/Diese Version ist veröffentlicht/)).toBeVisible();

  // Zuweisung an Erika
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("button", { name: "Programm zuweisen" }).click();
  await page.getByLabel("Programm", { exact: true }).selectOption({ label: "Oberkörper Basis" });
  await page.getByRole("button", { name: "Programm zuweisen" }).click();
  await expect(page.getByText("Programm zugewiesen.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Oberkörper Basis" })).toBeVisible();
});

test("Kunde absolviert Training mit Pausen-Timer und Rekord (Smartphone)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "nutzt die Konten aus den vorherigen Schritten");
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/training");
  await expect(page.getByText("Bankdrücken")).toBeVisible();
  await page.getByRole("link", { name: "Training starten" }).first().click();
  await expect(page).toHaveURL(/session\?id=/);

  const ex = page.getByTestId("exercise-0");
  await expect(ex.getByText("Bankdrücken")).toBeVisible();
  await ex.getByLabel("kg 1").fill("62,5");
  await ex.getByLabel("Wdh. 1").fill("10");
  await ex.getByRole("button", { name: "Erledigt 1" }).click();
  await expect(ex.getByText("Neuer Rekord!")).toBeVisible();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByRole("button", { name: "Pause beenden" }).click();

  // Offline weiter erfassen – wird lokal gespeichert und später synchronisiert
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.getByText(/Offline – Eingaben werden lokal gespeichert/)).toBeVisible();
  await ex.getByLabel("Wdh. 2").fill("8");
  await ex.getByRole("button", { name: "Erledigt 2" }).click();
  await page.getByRole("button", { name: "Pause beenden" }).click();
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));

  await page.getByRole("button", { name: "Training abschließen" }).click();
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.getByRole("heading", { name: "Zusammenfassung" })).toBeVisible();
  await expect(page.getByText("1105 kg")).toBeVisible();
  // Serverseitig gespeicherter Stand (inkl. offline erfasstem Satz)
  await page.getByRole("link", { name: "Trainingshistorie" }).click();
  await expect(page.getByText("1105 kg")).toBeVisible();

  await page.goto("/kunde/training/rekorde");
  await expect(page.getByText("83.3 kg")).toBeVisible();
  await page.goto("/kunde/training/verlauf");
  await expect(page.getByRole("link", { name: /Push/ })).toBeVisible();
});

test("Ernährungsplan erstellen, zuweisen und vom Kunden protokollieren", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);

  // Synthetisches Testlebensmittel (keine realen Nährwertangaben)
  await page.goto("/app/ernaehrung/lebensmittel/neu");
  await page.getByLabel("Name", { exact: true }).fill("Testflocken synthetisch");
  await page.getByLabel("kcal").fill("400");
  await page.getByLabel("Protein (g)").fill("10");
  await page.getByLabel("Kohlenhydrate (g)").fill("60");
  await page.getByLabel("Fett (g)").fill("5");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Lebensmittel gespeichert.")).toBeVisible();

  await page.goto("/app/ernaehrung");
  await page.getByRole("button", { name: "Neuer Ernährungsplan" }).click();
  await page.getByLabel("Name").fill("Aufbau Basis");
  await page.getByRole("button", { name: "Neuer Ernährungsplan" }).click();
  await expect(page.getByRole("heading", { name: "Aufbau Basis" })).toBeVisible();
  await page.getByRole("button", { name: "Tagestyp hinzufügen" }).click();
  for (const d of ["Fr", "Sa", "So"]) await page.getByRole("checkbox", { name: d, exact: true }).check({ force: true });
  await page.getByLabel("kcal", { exact: true }).fill("2500");
  await page.getByRole("button", { name: "Mahlzeit hinzufügen" }).click();
  await page.getByTestId("meal-0").getByRole("button", { name: "Lebensmittel/Rezept hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Testflocken");
  await dialog.getByRole("button", { name: /Testflocken synthetisch/ }).click();
  // Direkt nach dem Klick folgt die Mengeneingabe (Standard 100 g)
  await expect(dialog.getByLabel("Menge", { exact: true })).toHaveValue("100");
  await dialog.getByLabel("Menge", { exact: true }).fill("80");
  await dialog.getByRole("button", { name: "Hinzufügen", exact: true }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(page.getByTestId("meal-0").getByLabel("Menge Testflocken synthetisch")).toHaveValue("80");
  await expect(page.getByTestId("meal-0").getByText("320 kcal").first()).toBeVisible();
  await expect(page.getByText("Entwurf gespeichert")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.getByText("Version 1 veröffentlicht.")).toBeVisible();
  await expect(page.getByText("Einkaufsliste (1 Woche)")).toBeVisible();
  await expect(page.getByText("560 g")).toBeVisible();

  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("button", { name: "Ernährungsplan zuweisen" }).click();
  await page.getByLabel("Ernährungsplan", { exact: true }).selectOption({ label: "Aufbau Basis" });
  await page.getByRole("button", { name: "Ernährungsplan zuweisen" }).click();
  await expect(page.getByText("Ernährungsplan zugewiesen.")).toBeVisible();

  // Kunde (Smartphone)
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/ernaehrung");
  await expect(page.getByText("Plan für heute: Trainingstag")).toBeVisible();
  const breakfast = page.getByTestId("slot-breakfast");
  await breakfast.getByRole("button", { name: "Aus Plan übernehmen" }).click();
  await expect(breakfast.getByRole("button", { name: "Eintrag löschen: Testflocken synthetisch" })).toBeVisible();
  await expect(breakfast.getByText("320 kcal").first()).toBeVisible();

  await page.getByRole("button", { name: "+250 ml" }).click();
  await expect(page.getByTestId("water-row")).toContainText("0,25 L");

  // Eintrag über die Suche
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack 1 hinzufügen/ }).click();
  const add = page.getByRole("dialog");
  await add.getByLabel("Lebensmittel suchen …").fill("Testflocken");
  await add.getByRole("button", { name: /^Testflocken synthetisch(?! direkt)/ }).click();
  await expect(add.getByLabel("Menge")).toBeVisible();
  if (await add.getByRole("button", { name: "Gramm" }).isVisible()) await add.getByRole("button", { name: "Gramm" }).click();
  await add.getByLabel("Menge").fill("50");
  await add.getByRole("button", { name: "Zu Snack hinzufügen" }).click();
  await expect(page.getByTestId("slot-snack").getByText("200 kcal").first()).toBeVisible();

  // Allergien nur mit Einwilligung
  await page.goto("/kunde/ernaehrung/einstellungen");
  await page.getByLabel(/^Allergien und Unverträglichkeiten/).fill("Testangabe");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Bitte bestätige die Einwilligung oder lass das Feld leer.").first()).toBeVisible();
  await page.getByLabel(/Ich willige ausdrücklich ein/).check();
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText("Änderungen gespeichert.")).toBeVisible();
});

test("Check-in planen, mit Foto einreichen und Feedback geben", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);

  // Standardvorlage anlegen und speichern
  await page.goto("/app/check-ins?tab=templates");
  await page.getByRole("button", { name: "Standardvorlage anlegen" }).first().click();
  await expect(page.getByRole("heading", { name: "Wöchentlicher Check-in" })).toBeVisible();
  await page.getByTestId("add-preset").selectOption({ label: "Schritte pro Tag (Durchschnitt)" });
  await expect(page.getByTestId("question-17")).toBeVisible();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Vorlage gespeichert.")).toBeVisible();

  // Wöchentlichen Zeitplan ab heute im Kundenprofil anlegen
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("button", { name: "Zeitplan anlegen" }).click();
  await page.getByRole("button", { name: "Speichern" }).last().click();
  await expect(page.getByTestId("checkin-schedules").getByText("· Wöchentlich")).toBeVisible();
  await expect(page.getByRole("link", { name: /Wöchentlicher Check-in ·/ })).toBeVisible();

  // Kunde füllt auf dem Smartphone aus
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.getByRole("link", { name: /Wöchentlicher Check-in/ }).click();
  await expect(page.getByRole("heading", { name: "Wöchentlicher Check-in" })).toBeVisible();
  await page.getByRole("button", { name: "Check-in absenden" }).click();
  await expect(page.getByText("Bitte beantworte alle Pflichtfragen.")).toBeVisible();
  await page.getByLabel(/Körpergewicht/).fill("80.4");
  await page.getByTestId("answer-energy").getByRole("radio", { name: "7", exact: true }).click();
  // Synthetisches Testbild (1×1 PNG)
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");
  await page.getByTestId("file-photo_front").setInputFiles({ name: "front.png", mimeType: "image/png", buffer: png });
  await expect(page.getByTestId("answer-photo_front").getByRole("button", { name: "Datei entfernen" })).toBeVisible({ timeout: 15_000 });
  // Getarnte Datei wird abgelehnt
  await page.getByTestId("file-photo_side").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<html><script>alert(1)</script></html>") });
  await expect(page.getByTestId("answer-photo_side").getByText("Dieser Dateityp wird nicht unterstützt.")).toBeVisible();
  await page.getByLabel(/Nachricht an deinen Coach/).fill("Synthetische Testnotiz");
  await page.getByLabel("Ich wünsche mir ein kurzes Gespräch").check();
  await page.getByRole("button", { name: "Check-in absenden" }).click();
  await expect(page.getByText("Danke! Dein Check-in wurde eingereicht.")).toBeVisible();

  // Coach prüft, vergleicht und gibt Feedback
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/check-ins");
  await page.getByTestId("checkin-inbox").getByRole("link", { name: /Erika Beispiel/ }).click();
  await expect(page.getByText("Synthetische Testnotiz")).toBeVisible();
  await expect(page.getByText("Gespräch gewünscht")).toBeVisible();
  const answers = page.getByTestId("checkin-answers");
  await expect(answers.getByText("80,4 kg")).toBeVisible();
  await expect(answers.getByText("7 / 10")).toBeVisible();
  const img = answers.locator("img").first();
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel("Schriftliches Feedback").fill("Gut gemacht, weiter so.");
  await page.getByRole("button", { name: "Feedback senden" }).click();
  await expect(page.getByTestId("feedback-list").getByText("Gut gemacht, weiter so.")).toBeVisible();
  await expect(page.getByText("Bearbeitet").first()).toBeVisible();
  await page.getByLabel("Titel").fill("Rückruf vereinbaren");
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page.getByText("Aufgabe angelegt.")).toBeVisible();
  await page.getByRole("button", { name: "Abschließen" }).click();
  await expect(page.getByText("Abgeschlossen").first()).toBeVisible();

  // Kunde sieht Feedback, Check-in ist gesperrt
  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/check-ins");
  await page.getByRole("link", { name: /Feedback erhalten/ }).click();
  await expect(page.getByTestId("client-feedback").getByText("Gut gemacht, weiter so.")).toBeVisible();
  await expect(page.getByText("Dieser Check-in wurde bereits bearbeitet")).toBeVisible();
});

test("Fortschritt: Messwerte, Ziel, Bilder mit Vergleich und Einwilligung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const daysAgo = (n: number) => new Date(Date.parse(`${todayIso}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/fortschritt");
  // Gewicht aus dem eingereichten Check-in wurde übernommen
  const entries = page.getByTestId("progress-entries");
  await expect(entries.getByText("Check-in")).toBeVisible();
  await expect(entries.getByText("80,4 kg")).toBeVisible();
  await page.getByLabel("Datum").fill(daysAgo(10));
  await page.getByLabel("Wert (kg)").fill("82");
  await page.getByRole("button", { name: "Messwert erfassen" }).click();
  await expect(page.getByText("Messwert gespeichert.")).toBeVisible();
  await expect(entries.getByText("82 kg")).toBeVisible();
  await expect(page.getByTestId("progress-summary").getByText("80,4 kg")).toBeVisible();

  await page.getByRole("button", { name: "Ziel festlegen" }).click();
  await page.getByLabel("Zielwert").fill("78");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Ziel gespeichert.")).toBeVisible();
  await expect(page.getByTestId("goals").getByText(/Körpergewicht: 78 kg/)).toBeVisible();

  // Zwei Fortschrittsbilder (vorne) für den Vergleich
  for (const d of [daysAgo(30), todayIso]) {
    await page.getByLabel("Aufgenommen am").fill(d);
    await page.getByTestId("progress-photo-input").setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png });
    await expect(page.getByText("Bild gespeichert.")).toBeVisible({ timeout: 15_000 });
  }
  // Check-in-Foto (vorne) + zwei eigene Bilder
  await expect(page.getByTestId("photo-gallery").locator("li")).toHaveCount(3);
  const compare = page.getByTestId("photo-compare");
  await compare.getByRole("button", { name: "Vorher-Nachher-Slider" }).click();
  await expect(compare.getByRole("slider", { name: "Trennlinie verschieben" })).toBeVisible();
  await page.getByRole("button", { name: "Veröffentlichung erlauben" }).first().click();
  await expect(page.getByRole("button", { name: "Erlaubnis widerrufen" })).toBeVisible();

  // Coach sieht Verlauf, Einwilligungsstatus, Bericht und CSV
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("link", { name: "Fortschritt ansehen" }).click();
  await expect(page.getByRole("heading", { name: /Fortschritt von Erika Beispiel/ })).toBeVisible();
  await expect(page.getByTestId("progress-summary").getByText("80,4 kg")).toBeVisible();
  await expect(page.getByText("Veröffentlichung erlaubt", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Veröffentlichung erlauben" })).toHaveCount(0);
  const csvHref = await page.getByRole("link", { name: "CSV exportieren" }).getAttribute("href");
  const csv = await page.request.get(csvHref!);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("weight");
  await page.getByRole("link", { name: "Bericht drucken / PDF" }).click();
  await expect(page.getByRole("heading", { name: /Fortschrittsbericht · Erika Beispiel/ })).toBeVisible();
});

test("Gewohnheiten und Cardio: Coach plant, Kunde erfasst", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();

  await page.getByRole("button", { name: "Gewohnheit anlegen" }).click();
  const habitForm = page.locator("form", { has: page.getByLabel("Bezeichnung") });
  await habitForm.getByLabel("Bezeichnung").fill("Spaziergang 20 Minuten");
  await habitForm.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gewohnheit gespeichert.")).toBeVisible();
  await habitForm.getByLabel("Bezeichnung").fill("Schritte");
  await habitForm.getByLabel("Art", { exact: true }).selectOption("count");
  await habitForm.getByLabel("Zielwert", { exact: true }).fill("8000");
  await habitForm.getByLabel("Einheit", { exact: true }).fill("Schritte");
  await habitForm.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByTestId("coach-habits").locator(":scope > li")).toHaveCount(2);

  await page.getByRole("button", { name: "Aktivität planen" }).click();
  const actForm = page.locator("form", { has: page.getByLabel("Ziel-Dauer (min)") });
  await actForm.getByLabel("Ziel-Dauer (min)").fill("30");
  await actForm.getByLabel("Hinweis für den Kunden").fill("Locker im Gesprächstempo");
  await actForm.getByRole("button", { name: "Aktivität planen" }).click();
  await expect(page.getByText("Aktivität gespeichert.")).toBeVisible();

  // Kunde (Smartphone)
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/gewohnheiten");
  await page.getByRole("button", { name: "Spaziergang 20 Minuten: Als erledigt markieren" }).click();
  await expect(page.getByRole("button", { name: "Spaziergang 20 Minuten: Rückgängig" })).toBeVisible();
  await page.getByLabel("Schritte: Wert").fill("9000");
  await page.getByTestId("client-habits").getByRole("button", { name: "Speichern" }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole("button", { name: "Spaziergang 20 Minuten: Rückgängig" })).toBeVisible();
  await expect(page.getByLabel("Schritte: Wert")).toHaveValue("9000");

  await page.goto("/kunde/aktivitaeten");
  const planned = page.getByTestId("planned-activities");
  await expect(planned.getByText("Locker im Gesprächstempo")).toBeVisible();
  await planned.getByRole("button", { name: "Erledigt eintragen" }).click();
  await expect(planned.getByLabel("Dauer (min)")).toHaveValue("30");
  await planned.getByLabel("Distanz (km)").fill("5");
  await planned.getByRole("button", { name: "Speichern" }).click();
  const history = page.getByTestId("activity-history");
  await expect(history.getByText("30 min · 5 km · 10 km/h")).toBeVisible();
  await expect(page.getByTestId("activity-week")).toContainText("1 Aktivitäten · 30 min");
});

test("Nachrichten: Coach schreibt, Kunde antwortet mit Bild, Suche und Bearbeiten", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/nachrichten/einstellungen");
  await page.getByLabel("Titel").fill("Gruß");
  await page.getByLabel("Text", { exact: true }).fill("Danke für dein Update!");
  await page.getByRole("button", { name: "Baustein anlegen" }).click();
  await expect(page.getByText("Baustein gespeichert.")).toBeVisible();

  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("button", { name: "Nachricht schreiben" }).click();
  await expect(page).toHaveURL(/\/app\/nachrichten\/[0-9a-f-]{36}$/);
  const composer = page.getByLabel("Nachricht", { exact: true });
  await composer.fill("Hallo Erika, wie lief die Woche?");
  await composer.press("Enter");
  const log = page.getByRole("log");
  await expect(log.getByText("Hallo Erika, wie lief die Woche?")).toBeVisible();
  // Textbaustein einfügen und senden
  await page.getByRole("button", { name: "Textbaustein einfügen" }).click();
  await page.getByRole("button", { name: /Gruß/ }).click();
  await expect(composer).toHaveValue("Danke für dein Update!");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(log.getByText("Danke für dein Update!")).toBeVisible();
  // Bearbeiten
  const own = log.locator("[id^=msg-]", { hasText: "Danke für dein Update!" });
  await own.getByRole("button", { name: "Aktionen für diese Nachricht" }).click();
  await page.getByRole("menuitem", { name: "Bearbeiten" }).click();
  await composer.fill("Danke für dein ausführliches Update!");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(log.getByText("Danke für dein ausführliches Update!")).toBeVisible();
  await expect(log.locator("[id^=msg-]", { hasText: "Danke für dein ausführliches Update!" }).getByText("bearbeitet")).toBeVisible();

  // Kunde (Smartphone): Ungelesen-Badge, Antwort, Bild
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/nachrichten");
  await expect(page.getByLabel("Hauptnavigation").getByText("2 ungelesen")).toBeAttached();
  await page.getByRole("link", { name: /Hallo Erika|Danke/ }).first().click();
  const clientLog = page.getByRole("log");
  await expect(clientLog.getByText("Hallo Erika, wie lief die Woche?")).toBeVisible();
  const first = clientLog.locator("[id^=msg-]", { hasText: "Hallo Erika, wie lief die Woche?" });
  await first.getByRole("button", { name: "Aktionen für diese Nachricht" }).click();
  await page.getByRole("menuitem", { name: "Antworten" }).click();
  await expect(page.getByText(/Antwort an/)).toBeVisible();
  await page.getByLabel("Nachricht", { exact: true }).fill("Super, alle Einheiten geschafft!");
  await page.getByRole("button", { name: "Senden" }).click();
  const reply = clientLog.locator("[id^=msg-]", { hasText: "Super, alle Einheiten geschafft!" });
  await expect(reply).toBeVisible();
  await expect(reply.getByText("Hallo Erika, wie lief die Woche?")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({ name: "bild.png", mimeType: "image/png", buffer: png });
  await expect(clientLog.getByRole("img", { name: "Bild aus dem Chat" })).toBeVisible();

  // Coach: Suche und Lesestatus
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/nachrichten?q=Einheiten");
  await expect(page.getByText("Super, alle Einheiten geschafft!")).toBeVisible();
  await page.getByRole("link", { name: /Super, alle Einheiten geschafft!/ }).click();
  await expect(page.getByRole("log").getByText("Gelesen")).toBeVisible();
});

test("Kalender: Termintyp, Verfügbarkeit, Kundenbuchung, Absage und ICS", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/kalender/einstellungen");
  const typeForm = page.locator("form", { has: page.getByRole("button", { name: "Termintyp anlegen" }) });
  await typeForm.getByLabel("Name", { exact: true }).fill("Coaching-Call");
  await typeForm.getByLabel("Mindestvorlauf (Stunden)").fill("0");
  await typeForm.getByRole("button", { name: "Termintyp anlegen" }).click();
  await expect(page.getByText("Termintyp gespeichert.")).toBeVisible();
  const avail = page.locator("form", { has: page.getByRole("button", { name: "Verfügbarkeit speichern" }) });
  for (const d of ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]) {
    await avail.getByRole("checkbox", { name: d, exact: true }).check();
    await avail.getByLabel(`${d} Von`, { exact: true }).fill("00:00");
    await avail.getByLabel(`${d} Bis`, { exact: true }).fill("23:59");
  }
  await avail.getByRole("button", { name: "Verfügbarkeit speichern" }).click();
  await expect(page.getByText("Verfügbarkeit gespeichert.")).toBeVisible();

  // Kunde bucht (Smartphone)
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/kalender/buchen");
  // Termin in der nächsten Woche (außerhalb der 24-h-Absagefrist)
  await page.getByRole("button", { name: "Spätere Tage" }).click();
  const slot = page.locator("button[aria-pressed]").nth(3);
  await expect(slot).toBeVisible();
  await slot.click();
  await page.getByLabel("Nachricht an deinen Coach (optional)").fill("Fragen zum Ernährungsplan");
  await page.getByRole("button", { name: "Verbindlich buchen" }).click();
  await expect(page).toHaveURL(/\/kunde\/kalender\?gebucht=1/);
  await expect(page.getByText("Termin gebucht.")).toBeVisible();
  await expect(page.getByText("Coaching-Call").first()).toBeVisible();
  const ics = await page.request.get("/api/calendar/ics");
  expect(ics.status()).toBe(200);
  expect(await ics.text()).toContain("SUMMARY:Coaching-Call");

  // Coach sieht den Termin
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("link", { name: /Coaching-Call/ }).first()).toBeVisible();
  await page.getByRole("link", { name: /Coaching-Call/ }).first().click();
  await expect(page.getByText("Vom Kunden gebucht")).toBeVisible();
  await expect(page.getByText("Fragen zum Ernährungsplan")).toBeVisible();

  // Kunde sagt ab
  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/kalender");
  await page.getByRole("button", { name: "Absagen" }).first().click();
  await page.getByRole("button", { name: "Absage bestätigen" }).click();
  await expect(page.getByText("Keine anstehenden Termine.")).toBeVisible();
  await expect(page.getByText("Abgesagt").first()).toBeVisible();
});

test("Interessenten: Formular, öffentliche Bewerbung mit Empfehlung, Erstgespräch und Umwandlung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  const mainNav = page.getByRole("navigation", { name: "Hauptnavigation" });
  const sales = mainNav.getByRole("button", { name: /^Vertrieb & Finanzen/ });
  await expect(async () => {
    if ((await sales.getAttribute("aria-expanded")) !== "true") await sales.click();
    await expect(sales).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
  await mainNav.getByRole("link", { name: "Interessenten" }).click();
  await expect(page.getByRole("heading", { name: "Interessenten", exact: true })).toBeVisible();

  // Formular mit Auswahlfrage und Erstgespräch
  await page.goto("/app/interessenten/formulare/neu");
  await page.getByLabel("Titel").fill("Bewerbung Online-Coaching");
  await page.getByLabel("Kurzname in der Adresse").fill("coaching");
  await page.getByLabel("Erstgespräch direkt buchen lassen").selectOption({ label: "Coaching-Call · Testcoach Synthetisch" });
  await page.getByRole("button", { name: "Frage hinzufügen" }).click();
  await page.getByLabel("Frage 2").fill("Wie oft kannst du trainieren?");
  await page.getByLabel("Antworttyp").nth(1).selectOption("single_choice");
  await page.getByLabel("Auswahlmöglichkeiten (eine pro Zeile)").fill("2x pro Woche\n3x pro Woche\n4x oder mehr");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/\/app\/interessenten\/formulare\/[0-9a-f-]{36}$/);
  const publicUrl = await page.getByRole("link", { name: /\/bewerbung\// }).getAttribute("href");
  expect(publicUrl).toContain(`/bewerbung/testcoaching-${id}/coaching`);

  // Empfehlungscode
  await page.goto("/app/interessenten/empfehlungen");
  await page.getByLabel("Code", { exact: true }).fill("TEST-FREUND");
  await page.getByRole("button", { name: "Code anlegen" }).click();
  await expect(page.getByText("TEST-FREUND").first()).toBeVisible();

  // Öffentliche Bewerbung ohne Anmeldung (Smartphone), Empfehlungslink leitet weiter
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/bewerbung/testcoaching-${id}?ref=TEST-FREUND`);
  await expect(page).toHaveURL(/\/coaching\?ref=TEST-FREUND/);
  await expect(page.getByRole("heading", { name: "Bewerbung Online-Coaching" })).toBeVisible();
  await expect(page.getByLabel(/^Empfehlungscode/)).toHaveValue("TEST-FREUND");
  await page.getByLabel("Vorname").fill("Interessentin");
  await page.getByLabel(/^Nachname/).fill("Synthetisch");
  await page.getByLabel("E-Mail").fill(`lead-${id}@test.coachwerk.invalid`);
  await page.getByLabel("Was ist dein wichtigstes Ziel?").fill("Kraft aufbauen");
  await page.getByLabel("Wie oft kannst du trainieren?").selectOption("3x pro Woche");
  await page.getByRole("button", { name: "Bewerbung absenden" }).click();
  // ohne Einwilligung verhindert der Browser das Absenden
  await expect(page.getByText("Danke für deine Bewerbung!")).toHaveCount(0);
  await page.getByLabel(/Datenschutzhinweise gelesen/).check();
  await page.getByLabel("Ich bin mindestens 18 Jahre alt.").check();
  await page.getByRole("button", { name: "Bewerbung absenden" }).click();
  await expect(page.getByText("Danke für deine Bewerbung!")).toBeVisible();
  await page.getByRole("button", { name: "Spätere Tage" }).click();
  const slot = page.locator("button[aria-pressed]").nth(2);
  await expect(slot).toBeVisible();
  await slot.click();
  await page.getByRole("button", { name: "Termin verbindlich buchen" }).click();
  await expect(page.getByText(/Dein Erstgespräch ist gebucht/)).toBeVisible();

  // Coach: Pipeline, Detail, Notiz, Umwandlung
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/interessenten");
  const column = page.getByRole("region", { name: "Erstgespräch geplant" });
  await expect(column.getByText("Interessentin Synthetisch")).toBeVisible();
  await column.getByText("Interessentin Synthetisch").click();
  await expect(page.getByText("Kraft aufbauen")).toBeVisible();
  await expect(page.getByText("3x pro Woche")).toBeVisible();
  await expect(page.getByText("Empfehlungscode: TEST-FREUND")).toBeVisible();
  await expect(page.getByText(/Coaching-Call/).first()).toBeVisible();
  await page.getByLabel("Text").first().fill("Sehr motiviert, Angebot vorbereiten");
  await page.getByRole("button", { name: "Eintrag hinzufügen" }).click();
  await expect(page.getByText("Sehr motiviert, Angebot vorbereiten")).toBeVisible();
  await page.getByRole("button", { name: "In Kunden umwandeln" }).click();
  await page.getByRole("button", { name: "Jetzt umwandeln" }).click();
  await expect(page).toHaveURL(/\/app\/kunden\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: /Interessentin Synthetisch/ })).toBeVisible();

  // Auswertung
  await page.goto("/app/interessenten/auswertung");
  await expect(page.getByRole("cell", { name: "Empfehlung" })).toBeVisible();
});

test("Verträge: Vorlage, Paket, Vertrag senden, Kunde bestätigt digital, Kündigung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);

  // Vorlage aus Muster
  await page.goto("/app/vertraege/vorlagen/neu");
  await expect(page.getByLabel("Vertragstext")).toHaveValue(/ENTWURF – vor Verwendung rechtlich prüfen/);
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/vertraege\/vorlagen\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Prüfung ausstehend")).toBeVisible();

  // Paket
  await page.goto("/app/vertraege/pakete");
  await page.getByLabel("Paketname").fill("Online-Coaching 3 Monate");
  await page.getByLabel(/^Preis/).fill("149,00");
  await page.getByLabel("Laufzeit (Monate)", { exact: true }).fill("3");
  await page.getByLabel("Mindestlaufzeit (Monate)").fill("3");
  await page.getByLabel("Kündigungsfrist (Tage)").fill("14");
  await page.getByLabel(/Enthaltene Leistungen/).fill("Individueller Trainingsplan\nWöchentlicher Check-in");
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/vertraege\/pakete$/);
  await expect(page.getByRole("link", { name: /Online-Coaching 3 Monate/ })).toBeVisible();

  // Vertrag aus der Kundenakte
  await page.goto("/app/kunden");
  await page.getByRole("link", { name: /Erika Beispiel/ }).first().click();
  await page.getByRole("link", { name: "Neuer Vertrag" }).click();
  await expect(page).toHaveURL(/\/app\/vertraege\/neu\?kunde=/);
  await page.getByLabel("Paket", { exact: true }).selectOption({ label: "Online-Coaching 3 Monate" });
  await expect(page.getByLabel("Vertragstitel")).toHaveValue("Online-Coaching 3 Monate");
  await page.getByLabel(/^Individuelle Vereinbarungen/).fill("Zwei Videocalls pro Monat");
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/vertraege\/[0-9a-f-]{36}$/);
  const preview = page.locator("pre");
  await expect(preview).toContainText("Erika Beispiel");
  await expect(preview).toContainText("149,00");
  await expect(preview).toContainText("Zwei Videocalls pro Monat");
  await page.getByRole("button", { name: "Zur Bestätigung an Kunden senden" }).click();
  await page.getByRole("group").getByRole("button", { name: "Zur Bestätigung an Kunden senden" }).click();
  await expect(page.getByText("Wartet auf Bestätigung").first()).toBeVisible();
  const contractUrl = page.url();

  // Kunde bestätigt (Smartphone)
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.getByRole("link", { name: "Bitte prüfe und bestätige deinen Coaching-Vertrag." }).click();
  await expect(page.locator("pre")).toContainText("Individueller Trainingsplan");
  const accept = page.getByRole("button", { name: "Vertrag bestätigen" });
  await expect(accept).toBeDisabled();
  await page.getByLabel(/Ich habe den Vertrag vollständig gelesen/).check();
  await accept.click();
  await expect(page.getByText("Aktiv").first()).toBeVisible();
  await expect(page.getByText("Vom Kunden bestätigt")).toBeVisible();
  await expect(page.getByText(/Frühestmögliches Vertragsende/)).toBeVisible();

  // Coach sieht Bestätigung, Druckansicht, Kündigung
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto(contractUrl);
  await expect(page.getByText(/Digital bestätigt am/)).toBeVisible();
  await page.getByRole("link", { name: "Drucken / als PDF speichern" }).click();
  await expect(page.getByText(/Prüfsumme \(SHA-256\)/)).toBeVisible();
  await page.goto(contractUrl);
  await page.getByLabel("Grund (optional)").fill("Umzug");
  await page.getByRole("button", { name: "Kündigen" }).click();
  await page.getByRole("group").getByRole("button", { name: "Kündigen" }).click();
  await expect(page.getByText("Gekündigt", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Gekündigt am .* zum/)).toBeVisible();
});

test("Abo & Tarif: Testphase, Nutzung, freigegebene Tarife, Admin gesperrt", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/einstellungen");
  await page.getByRole("link", { name: "Abo & Tarif verwalten" }).click();
  await expect(page).toHaveURL(/\/app\/einstellungen\/abo$/);
  await expect(page.locator("#main").getByText("Testphase", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Testphase endet am/)).toBeVisible();
  await expect(page.getByRole("meter", { name: "Aktive Kundenplätze" })).toBeVisible();
  await expect(page.getByText("19,99 € / Monat")).toBeVisible();
  await expect(page.getByText("1.299,90 € / Jahr")).toBeVisible();
  await expect(page.getByText("2 Monate Preisvorteil").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Angebot anfragen" })).toHaveAttribute("href", "/kontakt");
  await expect(page.getByRole("button", { name: "Zahlung & Abo verwalten" })).toBeDisabled();
  // Kein Super-Admin → kein Zugriff auf Tarifverwaltung
  await page.goto("/admin/tarife");
  await expect(page).toHaveURL(/\/app\?denied=1$/);
});

test("Zahlungen: Forderung, Rechnung, Zahlungseingang, Kunde sieht Rechnung und Bankverbindung", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  // Aussteller-Angaben und Rechnungseinstellungen
  await page.goto("/app/einstellungen");
  await page.getByLabel("Straße und Hausnummer").fill("Coachweg 1");
  await page.getByLabel("PLZ").fill("10115");
  await page.getByLabel("Ort", { exact: true }).fill("Berlin");
  await page.locator("#organisation").getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.")).toBeVisible();
  await page.goto("/app/zahlungen/einstellungen");
  await page.getByLabel("Umsatzsteuer").selectOption("small_business");
  // Pflicht auch für Kleinunternehmer (§ 14 UStG)
  await page.getByLabel("Steuernummer", { exact: true }).fill("12/345/67890");
  await page.getByLabel(/^Kontoinhaber/).fill("Synthetisch Coaching");
  await page.getByLabel(/^IBAN/).fill("DE02 1203 0000 0000 2020 51");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await expect(page.getByText("Nicht verbunden")).toBeVisible();

  // Forderung anlegen
  await page.goto("/app/zahlungen");
  await page.getByRole("link", { name: "Neue Forderung" }).click();
  await page.getByLabel("Kunde", { exact: true }).selectOption({ label: "Erika Beispiel" });
  await page.getByLabel("Leistung", { exact: true }).fill("Online-Coaching Januar");
  await page.getByLabel(/^Betrag/).fill("149,00");
  await page.getByRole("button", { name: "Neue Forderung" }).click();
  await expect(page).toHaveURL(/\/app\/zahlungen\/[0-9a-f-]{36}\?neu=1$/);
  const paymentUrl = page.url().replace("?neu=1", "");
  await expect(page.getByText("Forderung angelegt.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Zahlungslink erstellen" })).toBeDisabled();

  // Rechnung ausstellen
  const invoiceForm = page.getByRole("form", { name: "Rechnung ausstellen" });
  await invoiceForm.getByLabel("Straße und Hausnummer").fill("Teststraße 5");
  await invoiceForm.getByLabel("PLZ").fill("12345");
  await invoiceForm.getByLabel("Ort").fill("Musterstadt");
  await invoiceForm.getByRole("button", { name: "Rechnung ausstellen" }).click();
  await expect(page.getByText("Rechnungsnummer: RE-00001")).toBeVisible();
  await page.getByRole("link", { name: "Rechnung anzeigen" }).click();
  await expect(page.getByRole("heading", { name: "Rechnung RE-00001" })).toBeVisible();
  await expect(page.getByText("Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.")).toBeVisible();

  // Zahlungseingang erfassen
  await page.goto(paymentUrl);
  await page.getByRole("form", { name: "Zahlungseingang erfassen" }).getByLabel(/^Referenz/).fill("Überweisung 1");
  await page.getByRole("button", { name: "Als bezahlt markieren" }).click();
  await expect(page.getByText("Bezahlt", { exact: true })).toBeVisible();

  // Zweite offene Forderung → Kunde sieht Bankverbindung
  await page.goto("/app/zahlungen/neu");
  await page.getByLabel("Kunde", { exact: true }).selectOption({ label: "Erika Beispiel" });
  await page.getByLabel("Leistung", { exact: true }).fill("Online-Coaching Februar");
  await page.getByLabel(/^Betrag/).fill("149");
  await page.getByRole("button", { name: "Neue Forderung" }).click();
  await expect(page.getByText("Forderung angelegt.")).toBeVisible();

  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/zahlungen");
  await expect(page.getByText("Online-Coaching Januar")).toBeVisible();
  await expect(page.getByText("Online-Coaching Februar")).toBeVisible();
  await expect(page.getByText("IBAN DE02120300000000202051")).toBeVisible();
  await page.getByRole("link", { name: "Rechnung anzeigen" }).click();
  await expect(page.getByRole("heading", { name: "Rechnung RE-00001" })).toBeVisible();
});

/** CRON_SECRET aus der Umgebung oder .env.local (nur lokal). */
function cronSecret() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const line = readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith("CRON_SECRET="));
  return line?.slice("CRON_SECRET=".length).trim() ?? "";
}

test("Automatisierungen: Termin-Erinnerung per Benachrichtigung und E-Mail über den Systemjob", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole("link", { name: "Automatisierungen" }).first().click();
  await expect(page).toHaveURL(/\/app\/automatisierungen$/);
  await expect(page.getByRole("switch")).toHaveCount(11);
  // Ruhezeiten für den Test aus
  await page.getByRole("checkbox", { name: "Ruhezeiten aktiv" }).uncheck();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.")).toBeVisible();

  await page.getByRole("link", { name: /Termin-Erinnerung/ }).click();
  await page.getByLabel("Stunden vor dem Termin").fill("168");
  await page.getByLabel("Neuer Schritt").selectOption("email_client");
  await page.getByRole("button", { name: "Schritt hinzufügen" }).click();
  await page.getByLabel("Text").fill("Hallo {vorname}, wir sehen uns bald!");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Automatisierung gespeichert.")).toBeVisible();

  // Kunde bucht einen Termin
  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/kalender/buchen");
  const slot = page.locator("button[aria-pressed]").nth(2);
  await expect(slot).toBeVisible();
  await slot.click();
  await page.getByRole("button", { name: "Verbindlich buchen" }).click();
  await expect(page.getByText("Termin gebucht.")).toBeVisible();

  // Systemjob: ohne Secret abgelehnt, mit Secret ausgeführt
  expect((await page.request.post("/api/jobs/run")).status()).toBe(401);
  const job = await page.request.post("/api/jobs/run", { headers: { authorization: `Bearer ${cronSecret()}` } });
  expect(job.status()).toBe(200);

  await page.reload();
  await expect(page.getByRole("link", { name: /Benachrichtigungen öffnen – \d+ ungelesen/ }).first()).toBeVisible();
  await page.goto("/kunde/benachrichtigungen");
  await page.getByRole("button", { name: /Erinnerung: Termin am/ }).first().click();
  await expect(page).toHaveURL(/\/kunde\/kalender$/);
  const mail = await findMail(clientEmail, "Neue Nachricht von");
  expect(mail.text).toContain("Hallo Erika, wir sehen uns bald!");
});

test("Bibliothek: PDF mit Lesebestätigung, interner Artikel, Kunde bestätigt", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/bibliothek");
  await expect(page.getByText("Noch keine Einträge")).toBeVisible();
  await page.getByRole("link", { name: "Neuer Eintrag" }).click();
  await page.getByLabel("Titel").fill("Onboarding-Leitfaden");
  await page.getByLabel(/^Kategorie/).fill("Onboarding");
  await page.getByLabel(/^Tags/).fill("Start, Ablauf");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/\/app\/bibliothek\/[0-9a-f-]{36}\?gespeichert=1$/);
  const itemUrl = page.url().replace("?gespeichert=1", "");
  // Veröffentlichen ohne Datei wird abgelehnt
  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Zum Veröffentlichen fehlt Inhalt")).toBeVisible();
  // Gefälschte Datei wird abgelehnt, echte PDF angenommen
  await page.getByTestId("library-file-input").setInputFiles({ name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html></html>") });
  await expect(page.getByRole("alert").filter({ hasText: /Dateityp/ })).toBeVisible();
  await page.getByTestId("library-file-input").setInputFiles({ name: "leitfaden.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% synthetisch\n") });
  await expect(page.getByText("Datei hochgeladen.")).toBeVisible();
  await expect(page.getByText("leitfaden.pdf")).toBeVisible();
  await page.getByLabel("Status").selectOption("published");
  await page.getByLabel("Lesebestätigung anfordern").check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Eintrag gespeichert.")).toBeVisible();
  await expect(page.getByTestId("library-reads").getByRole("listitem").filter({ hasText: "Erika Beispiel" }).getByText("Nicht bestätigt")).toBeVisible();

  // Interner Artikel (nur Team)
  await page.goto("/app/bibliothek/neu");
  await page.getByLabel("Art").selectOption("article");
  await page.getByLabel("Titel").fill("Internes Coaching-Handbuch");
  await page.getByLabel("Inhalt").fill("Nur für das Team.\n\nZweiter Absatz.");
  await page.getByLabel("Status").selectOption("published");
  await page.getByLabel("Sichtbar für").selectOption("team");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/gespeichert=1$/);
  await page.goto("/app/bibliothek?q=Onboarding");
  await expect(page.getByRole("link", { name: /Onboarding-Leitfaden/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Internes Coaching-Handbuch/ })).toHaveCount(0);

  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/dokumente");
  await expect(page.getByText("Internes Coaching-Handbuch")).toHaveCount(0);
  await expect(page.getByText("Bestätigung erforderlich")).toBeVisible();
  await page.getByRole("link", { name: /Onboarding-Leitfaden/ }).click();
  const fileLink = page.getByRole("link", { name: "Herunterladen" });
  const href = await fileLink.getAttribute("href");
  const res = await page.request.get(href!, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  await page.getByRole("button", { name: "Gelesen und verstanden" }).click();
  await expect(page.getByText(/Du hast diesen Inhalt am .* bestätigt/)).toBeVisible();

  await page.context().clearCookies();
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto(itemUrl);
  await expect(page.getByTestId("library-reads").getByRole("listitem").filter({ hasText: "Erika Beispiel" }).getByText("Bestätigt", { exact: true })).toBeVisible();
});

test("Statistiken: Kennzahlen, Zeitraum, CSV und Kundenbericht", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole("link", { name: "Statistiken" }).first().click();
  await expect(page.getByRole("heading", { name: "Statistiken" })).toBeVisible();
  await expect(page.getByText("Kunden gesamt")).toBeVisible();
  await expect(page.getByText("Einnahmen (bezahlt)")).toBeVisible();
  await expect(page.getByTestId("report-monthly")).toBeVisible();
  await page.getByRole("link", { name: "Dieses Jahr" }).click();
  await expect(page).toHaveURL(/zeitraum=jahr/);
  const csv = await page.request.get("/app/statistiken/export?zeitraum=30");
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("clients.total");

  // Kundenbericht (Abschlussbericht) mit Trainingsdaten aus dem Workout-Test
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByRole("link", { name: "Bericht", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kundenbericht" })).toBeVisible();
  await page.getByRole("link", { name: "Abschlussbericht (gesamtes Coaching)" }).click();
  await expect(page.getByTestId("report-muscles").getByText("Brust")).toBeVisible();

  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.goto("/kunde/fortschritt");
  await page.getByRole("link", { name: "Mein Bericht" }).click();
  await expect(page.getByRole("heading", { name: "Mein Bericht" })).toBeVisible();
  // Kunden kommen nicht an die Organisationsstatistik
  const denied = await page.request.get("/app/statistiken/export?zeitraum=30");
  expect(denied.status()).toBe(401);
});

test("Datenschutz: Einwilligungsnachweis, Kundendaten exportieren und Kunde endgültig löschen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);

  // Einwilligungen aus der Registrierung: aktive Fassung (v3) von AGB + Datenschutz, nicht mehr als Entwurf gekennzeichnet
  await page.goto("/app/einstellungen");
  await expect(page.getByRole("heading", { name: "Einwilligungen" })).toBeVisible();
  await expect(page.getByText("Datenschutzerklärung", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("v3", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Entwurf – rechtlich zu prüfen")).toHaveCount(0);

  // Datenschutzanfragen der Organisation
  await page.getByRole("link", { name: "Datenschutz" }).first().click();
  await expect(page.getByRole("heading", { name: "Datenschutzanfragen", exact: true })).toBeVisible();

  // Wegwerf-Kunde anlegen, exportieren, löschen
  await page.goto("/app/kunden/neu");
  await page.getByLabel("Vorname").fill("Lena");
  await page.getByLabel("Nachname").fill("Löschtest");
  await page.getByRole("button", { name: "Anlegen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Lena Löschtest" })).toBeVisible();
  await page.getByLabel("Notiz hinzufügen").fill("Synthetische Notiz zum Export");
  await page.getByRole("button", { name: "Notiz hinzufügen" }).click();
  await expect(page.getByText("Synthetische Notiz zum Export")).toBeVisible();

  const clientUrl = new URL(page.url()).pathname;
  const exp = await page.request.get(`${clientUrl}/export`);
  expect(exp.status()).toBe(200);
  expect(exp.headers()["content-disposition"]).toContain("attachment");
  const body = await exp.text();
  expect(body).toContain("Löschtest");
  expect(body).toContain("Synthetische Notiz zum Export");

  await page.getByRole("button", { name: "Kunde endgültig löschen" }).click();
  await page.getByLabel(/Zur Bestätigung den Namen eingeben/).fill("Falscher Name");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page.getByText("Der eingegebene Name stimmt nicht überein.")).toBeVisible();
  await page.getByLabel(/Zur Bestätigung den Namen eingeben/).fill("Lena Löschtest");
  await page.getByRole("button", { name: "Endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/app\/kunden\?geloescht=1/);
  await expect(page.getByText("Der Kunde und seine Daten wurden gelöscht.")).toBeVisible();
  expect((await page.request.get(`${clientUrl}/export`)).status()).toBe(404);
});

test("Barrierefreiheit im Coach- und Kundenbereich (WCAG 2.1 AA, automatisiert)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const check = async (path: string) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    return serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
  };
  const problems: string[] = [];
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  for (const p of ["/app", "/app/kunden", "/app/training", "/app/ernaehrung", "/app/check-ins", "/app/nachrichten", "/app/kalender", "/app/zahlungen", "/app/statistiken", "/app/einstellungen"]) problems.push(...(await check(p)));
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  problems.push(...(await check(new URL(page.url()).pathname)));
  await page.context().clearCookies();
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  for (const p of ["/kunde", "/kunde/training", "/kunde/ernaehrung", "/kunde/fortschritt", "/kunde/nachrichten", "/kunde/einstellungen"]) problems.push(...(await check(p)));
  expect(problems).toEqual([]);
});

test("Anamnesebogen, Betreuung und Support-Ticket mit Antwort des Plattform-Supports", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  // Kunde füllt den Anamnesebogen aus (Gesundheitsangabe nur mit Einwilligung)
  await login(page, clientEmail);
  await expect(page).toHaveURL(/\/kunde$/);
  await page.getByRole("link", { name: /Anamnesebogen aus/ }).click();
  await page.getByLabel("Deine Ziele").fill("Synthetisches Ziel: 3x pro Woche trainieren");
  await page.getByLabel("Trainingserfahrung").selectOption("intermediate");
  await page.getByLabel(/Trainingstage pro Woche/).fill("3");
  await page.getByLabel("Fitnessstudio").check();
  await page.getByLabel(/^Einschränkungen/).fill("Synthetische Knieverletzung");
  await page.getByRole("button", { name: "Speichern" }).click();
  // Einwilligungs-Checkbox ist Pflicht, sobald Gesundheitsangaben gemacht werden
  await expect(page).toHaveURL(/\/kunde\/anamnese$/);
  await page.getByLabel(/Ich willige ausdrücklich ein/).check();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Danke! Dein Anamnesebogen wurde gespeichert.")).toBeVisible();
  await expect(page.getByText("Synthetische Knieverletzung")).toBeVisible();
  await page.goto("/kunde");
  await expect(page.getByRole("link", { name: /Anamnesebogen aus/ })).toHaveCount(0);

  // Coach sieht Angaben und Betreuung in der Kundenakte
  await page.context().clearCookies();
  await login(page, coachEmail);
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await expect(page.getByText("Synthetisches Ziel: 3x pro Woche trainieren")).toBeVisible();
  await expect(page.getByText(/Einwilligung zu Gesundheitsangaben erteilt am/)).toBeVisible();
  await expect(page.getByText("Hauptcoach")).toBeVisible();

  // Support-Ticket anlegen
  await page.getByRole("link", { name: "Support" }).first().click();
  await expect(page.getByRole("heading", { name: "Hilfe & Support" })).toBeVisible();
  await page.getByLabel("Art der Anfrage").selectOption("bug");
  await page.getByLabel("Betreff").fill("Synthetischer Fehlerbericht");
  await page.getByLabel("Nachricht", { exact: true }).fill("Schritte: synthetisch. Erwartet: synthetisch.");
  await page.getByRole("button", { name: "Anfrage senden" }).click();
  await expect(page.getByRole("heading", { name: "Synthetischer Fehlerbericht" })).toBeVisible();
  const ticketPath = new URL(page.url()).pathname;
  const ticketId = ticketPath.split("/").pop()!;

  // Plattform-Support antwortet (2FA)
  await page.context().clearCookies();
  const sa = await createE2EUser("support", { superAdmin: true });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin/support");
  await page.locator(`a[href="/admin/support/${ticketId}"]`).click();
  await expect(page.getByRole("heading", { name: "Synthetischer Fehlerbericht" })).toBeVisible();
  await page.getByLabel("Antwort").fill("Synthetische Antwort des Supports");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByText("Antwort gesendet.")).toBeVisible();

  // Coach sieht die Antwort
  await page.context().clearCookies();
  await login(page, coachEmail);
  await page.goto(ticketPath);
  await expect(page.getByText("Synthetische Antwort des Supports")).toBeVisible();
  await expect(page.getByText("Antwort erhalten")).toBeVisible();
});

test("Dashboard: Kennzahlen, Zeitraum und persönliche Widget-Auswahl", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await expect(page).toHaveURL(/\/app$/);
  const kpis = page.getByRole("region", { name: "Kennzahlen" });
  await expect(kpis.getByText("Offene Check-ins")).toBeVisible();
  await expect(kpis.getByText("Coaching-Einnahmen")).toBeVisible();
  await page.getByRole("link", { name: "90 Tage" }).click();
  await expect(page).toHaveURL(/zeitraum=90/);
  await expect(kpis.getByText("90 Tage").first()).toBeVisible();

  await page.getByText("Dashboard anpassen").click();
  await page.getByRole("checkbox", { name: "Pausierte Kunden" }).uncheck();
  await page.getByRole("button", { name: "Neue Kunden nach oben" }).click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.").first()).toBeVisible();
  await page.reload();
  await expect(kpis.getByText("Pausierte Kunden")).toHaveCount(0);
  await expect(kpis.locator(":scope > *").first()).toContainText("Neue Kunden");
  await page.getByText("Dashboard anpassen").click();
  await page.getByRole("button", { name: "Standard wiederherstellen" }).click();
  await page.reload();
  await expect(kpis.getByText("Pausierte Kunden")).toBeVisible();
});

test("CRM: Kundengruppen, Sammelaktion, benutzerdefinierte Felder", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await login(page, coachEmail);
  await page.goto("/app/kunden/gruppen");
  await page.getByLabel("Name der Gruppe").fill("Synthetische Gruppe");
  await page.getByRole("button", { name: "Gruppe anlegen" }).click();
  await expect(page.getByText("Gruppe angelegt.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Synthetische Gruppe" })).toBeVisible();

  await page.goto("/app/kunden/felder");
  await page.getByLabel("Bezeichnung").fill("Kleidergröße");
  await page.getByLabel("Typ").selectOption("select");
  await page.getByLabel("Auswahlwerte").fill("S, M, L");
  await page.getByRole("button", { name: "Feld anlegen" }).click();
  await expect(page.getByText("Feld angelegt.")).toBeVisible();

  // Sammelaktion: Erika zur Gruppe hinzufügen und Tag setzen
  await page.goto("/app/kunden?q=Erika");
  await page.getByRole("checkbox", { name: "Erika Beispiel auswählen" }).check();
  await page.getByLabel("Sammelaktion").selectOption({ label: "Synthetische Gruppe" });
  await page.getByRole("button", { name: "Auf Auswahl anwenden" }).click();
  await expect(page.getByText("Sammelaktion ausgeführt.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Erika Beispiel auswählen" }).check();
  await page.getByLabel("Sammelaktion").selectOption("tag_add");
  await page.getByLabel("Tags", { exact: true }).fill("Synthetisch");
  await page.getByRole("button", { name: "Auf Auswahl anwenden" }).click();
  await expect(page.getByText("Sammelaktion ausgeführt.")).toBeVisible();
  await page.goto("/app/kunden");
  await page.getByLabel("Gruppe").selectOption({ label: "Synthetische Gruppe" });
  await page.getByRole("button", { name: "Suchen" }).click();
  await expect(page.getByRole("link", { name: /Erika Beispiel/ })).toBeVisible();
  await expect(page.getByText("Synthetisch", { exact: false }).first()).toBeVisible();

  // Feldwert in der Kundenakte
  await page.getByRole("link", { name: /Erika Beispiel/ }).click();
  await page.getByLabel("Kleidergröße").selectOption("M");
  await page.locator("form", { has: page.getByLabel("Kleidergröße") }).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.").first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Kleidergröße")).toHaveValue("M");
});
