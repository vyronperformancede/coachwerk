import { expect, test, type Page } from "@playwright/test";
import { coachWithOrg, login, service } from "./fixtures";
import { createE2EUser } from "./admin-setup";

/**
 * Passkey-Anmeldung (Face ID / Fingerabdruck) mit einem virtuellen Authenticator (Chrome DevTools Protocol).
 * Läuft nur gegen localhost (WebAuthn-RP-ID des lokalen Stacks) und nur in Chromium.
 */
test.describe.configure({ mode: "serial" });

async function setFlag(enabled: boolean) {
  const { error } = await service().from("feature_flags").update({ enabled }).eq("key", "auth.passkey");
  if (error) throw error;
}

async function virtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
}

/** Autofill (Conditional UI) abschalten, damit die Schaltfläche geprüft wird – der virtuelle Authenticator bestätigt sofort. */
async function withoutAutofill(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window.PublicKeyCredential, "isConditionalMediationAvailable", { value: async () => false });
  });
}

async function signOut(page: Page) {
  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
}

test.beforeAll(() => setFlag(true));
test.afterAll(() => setFlag(false));

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== "chromium", "virtueller Authenticator nur in Chromium");
});

test("Coach richtet Passkey ein und meldet sich ohne Passwort an", async ({ page }) => {
  const { coach } = await coachWithOrg("passkey-coach");
  await virtualAuthenticator(page);
  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen#passkeys");
  const panel = page.getByTestId("passkey-panel");
  await expect(panel).toBeVisible();
  await panel.getByTestId("passkey-add").click();
  await expect(panel.getByText("Passkey gespeichert.")).toBeVisible();
  await expect(panel.getByTestId("passkey-list").locator("li")).toHaveCount(1);

  // Autofill: Passkey-Vorschlag im E-Mail-Feld meldet ohne Klick an
  await signOut(page);
  await page.goto("/login");
  await page.waitForURL((u) => u.pathname.startsWith("/app"));

  // Schaltfläche „Mit Face ID / Passkey anmelden“
  await signOut(page);
  await withoutAutofill(page);
  await page.goto("/login");
  await page.getByTestId("passkey-login-button").click();
  await page.waitForURL((u) => u.pathname.startsWith("/app"));

  // Entfernen
  await page.goto("/app/einstellungen#passkeys");
  await panel.getByRole("button", { name: "Passkey entfernen" }).click();
  await panel.getByRole("button", { name: "Passkey entfernen", exact: true }).last().click();
  await expect(panel.getByTestId("passkey-list")).toHaveCount(0);
});

test("Passkey ersetzt nicht die 2FA: Code wird weiterhin verlangt", async ({ page }) => {
  const user = await createE2EUser("passkey-mfa", { superAdmin: true });
  await virtualAuthenticator(page);
  await withoutAutofill(page);
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(user.email);
  await page.getByLabel("Passwort").fill(user.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.waitForURL(/\/login\/mfa/);
  await page.getByLabel("Bestätigungscode").fill(user.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));

  await page.goto("/sicherheit#passkeys");
  await page.getByTestId("passkey-add").click();
  await expect(page.getByText("Passkey gespeichert.")).toBeVisible();

  await signOut(page);
  await page.goto("/login?next=/admin");
  await page.getByTestId("passkey-login-button").click();
  await page.waitForURL(/\/login\/mfa/);
  // Ohne Code kein Admin-Bereich
  await page.goto("/admin");
  await expect(page).not.toHaveURL(/\/admin$/);
});

test("Ohne Schalter keine Passkey-Schaltfläche", async ({ page }) => {
  await setFlag(false);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Anmelden", exact: true })).toBeVisible();
  await expect(page.getByTestId("passkey-login-button")).toHaveCount(0);
  await setFlag(true);
});
