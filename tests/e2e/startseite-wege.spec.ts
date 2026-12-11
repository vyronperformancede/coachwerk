import { expect, test } from "@playwright/test";
import { service } from "./fixtures";

/** Startseite: zwei Registrierungswege (Coach / Selbst-Tracker) nur bei aktivem Schalter signup.self_tracking. */
const setFlag = (enabled: boolean) =>
  service().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });

test.describe.configure({ mode: "serial" });
let before = false;
test.beforeAll(async () => {
  before = Boolean((await service().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
});
test.afterAll(async () => { await setFlag(before); });

test("ohne Schalter: nur Coach-Registrierung", async ({ page }) => {
  await setFlag(false);
  await page.goto("/");
  await expect(page.getByTestId("signup-paths")).toHaveCount(0);
  await expect(page.locator('a[href="/registrieren?art=selbst"]')).toHaveCount(0);
});

test("mit Schalter: zwei Wege, Registrierung mit vorgewählter Kontoart", async ({ page }) => {
  await setFlag(true);
  await page.goto("/");
  const paths = page.getByTestId("signup-paths");
  await expect(paths.getByRole("heading", { name: "Für mich selbst" })).toBeVisible();
  await expect(paths.getByRole("heading", { name: "Als Coach" })).toBeVisible();
  await paths.getByRole("link", { name: "Kostenlos starten" }).click();
  await expect(page).toHaveURL(/\/registrieren\?art=selbst$/);
  await expect(page.locator('input[name="accountType"][value="self"]')).toBeChecked();
  await page.goto("/registrieren?art=coach");
  await expect(page.locator('input[name="accountType"][value="coach"]')).toBeChecked();
});
