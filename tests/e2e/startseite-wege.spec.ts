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

test("Funktionen: Umschalter Coaches / Selbst-Tracker", async ({ page }) => {
  await setFlag(true);
  await page.goto("/?fuer=coach");
  const features = page.getByTestId("home-features");
  await expect(features).toHaveAttribute("data-path", "coach");
  await expect(features.locator('[data-feature="clients"]')).toBeVisible();
  await page.getByTestId("features-paths").getByRole("link", { name: "Für Selbst-Tracker" }).click();
  await expect(page).toHaveURL(/\?fuer=selbst#funktionen$/);
  await expect(features).toHaveAttribute("data-path", "selbst");
  await expect(features.locator('[data-feature="coachFinder"]')).toContainText("Mit Premium");
  await expect(features.getByRole("link", { name: "Abos und Preise vergleichen" })).toHaveAttribute("href", "/preise?fuer=selbst");
  await setFlag(false);
  await page.goto("/?fuer=selbst");
  await expect(page.getByTestId("features-paths")).toHaveCount(0);
  await expect(features).toHaveAttribute("data-path", "coach");
});

test("Funktionen: Kurzvideo öffnet im Dialog", async ({ page }) => {
  await page.goto("/?fuer=coach");
  const card = page.getByTestId("home-features").locator('[data-feature="clients"]');
  await card.getByTestId("feature-video").click();
  const video = page.locator("dialog[open] video");
  // Desktop 16:9, schmale Bildschirme Hochformat
  await expect(video).toHaveAttribute("src", /^\/videos\/funktionen\/de\/coach-clients(-hoch)?\.mp4$/);
  await page.getByRole("dialog").getByRole("button", { name: "Schließen" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const res = await page.request.get("/videos/funktionen/de/coach-clients.webp");
  expect(res.ok()).toBe(true);
});
