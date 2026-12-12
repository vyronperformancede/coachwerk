import { expect, test } from "@playwright/test";

/** Öffentliche Seiten: Sprachauswahl in der Kopfzeile (Desktop), im Mobilmenü und auf den Anmeldeseiten. */
test.use({ locale: "de-DE" });

test("Sprache wechseln gilt für alle öffentlichen Seiten", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  if (isMobile) {
    await page.getByRole("button", { name: "Menü" }).click();
    await page.getByRole("group", { name: "Sprache wählen" }).getByRole("button", { name: /English/ }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#site-mobile-nav")).toHaveCount(0);
  } else {
    await page.getByRole("button", { name: /Sprache wählen/ }).click();
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  }
  await page.goto("/preise");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/login");
  await page.getByRole("group", { name: "Choose language" }).getByRole("button", { name: /Türkçe/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
});
