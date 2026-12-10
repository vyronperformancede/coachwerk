import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Barrierefreiheit (WCAG 2.1 AA, automatisiert prüfbarer Teil) für öffentliche Seiten und Anmeldung. */
const PAGES = ["/", "/funktionen", "/preise", "/faq", "/hilfe", "/ueber-uns", "/fuer-online-coaches", "/neuerungen", "/status", "/kontakt", "/login", "/registrieren", "/passwort-vergessen", "/impressum", "/datenschutz"];

for (const path of PAGES) {
  test(`Barrierefreiheit: ${path}`, async ({ page }) => {
    await page.goto(path);
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}
