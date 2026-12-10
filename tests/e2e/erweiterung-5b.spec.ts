import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 5b: Mikronährstoffe, Rezeptimport (JSON-LD) und Skalierung. */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId } = await coachWithOrg("p5b-coach");
  return { coach, orgId, recipeId: "" };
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

const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebPage", name: "Seite" },
    {
      "@type": "Recipe", name: "Haferbrei mit Beeren", recipeYield: "2 Portionen", prepTime: "PT10M",
      recipeIngredient: ["100 g Haferflocken", "300 ml Milch", "Beeren"],
      recipeInstructions: [{ "@type": "HowToStep", text: "Alles aufkochen." }],
      nutrition: { calories: "9999 kcal" },
    },
  ],
});

test("Lebensmittel mit Mikronährstoffen anlegen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(90_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/ernaehrung/lebensmittel/neu");
  await page.getByLabel("Name", { exact: true }).fill("Testpaprika");
  await page.getByLabel("kcal", { exact: true }).fill("31");
  await page.getByText("Mikronährstoffe", { exact: true }).click();
  await page.getByLabel("Vitamin C (mg)").fill("127,5");
  await page.getByLabel("Kalium (mg)").fill("211");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/lebensmittel\?saved=1/);
  const { data } = await service().from("foods").select("micros").eq("organization_id", ctx.orgId).eq("name", "Testpaprika").single();
  expect(data!.micros).toEqual({ vit_c_mg: 127.5, potassium_mg: 211 });
});

test("Rezept aus JSON-LD importieren, Zutaten zuordnen und skalieren", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/ernaehrung/rezepte/import");
  await page.getByLabel(/^Rezeptdaten/).fill(jsonLd);
  await page.getByLabel(/^Quelle \(URL\)/).fill("https://example.org/haferbrei");
  await page.getByLabel("Ich habe die Rechte, dieses Rezept zu verwenden.").check();
  await page.getByRole("button", { name: "Rezept importieren" }).click();
  await expect(page).toHaveURL(/\/app\/ernaehrung\/rezepte\/[0-9a-f-]{36}\?importiert=1/);
  ctx.recipeId = page.url().match(/rezepte\/([0-9a-f-]{36})/)![1];
  const pending = page.getByTestId("pending-ingredients");
  await expect(pending).toContainText("100 g Haferflocken");
  await expect(pending).toContainText("Beeren");
  const { data: r } = await service().from("recipes").select("servings, prep_minutes, source_url, pending_ingredients").eq("id", ctx.recipeId).single();
  expect(r).toEqual({ servings: 2, prep_minutes: 10, source_url: "https://example.org/haferbrei", pending_ingredients: ["100 g Haferflocken", "300 ml Milch", "Beeren"] });

  // Eine Zutat als erledigt markieren
  await pending.getByRole("button", { name: "Erledigt" }).last().click();
  await expect(pending).not.toContainText("Beeren");
  await expect(pending).toContainText("300 ml Milch");

  // Zutat mit Mikronährstoffen hinterlegen und skalieren
  const foodId = crypto.randomUUID();
  await service().from("foods").insert({ id: foodId, organization_id: ctx.orgId, name: "Haferflocken Test", unit: "g", kcal: 370, protein_g: 13, carbs_g: 59, fat_g: 7, serving_size: 50, serving_label: "Portion", micros: { iron_mg: 4, magnesium_mg: 130 } });
  await service().from("recipe_ingredients").insert({ recipe_id: ctx.recipeId, organization_id: ctx.orgId, food_id: foodId, amount: 100, sort_order: 0 });
  await page.goto(`/app/ernaehrung/rezepte/${ctx.recipeId}`);
  await expect(page.getByText("Mikronährstoffe pro Portion")).toBeVisible();
  await page.locator("input[name=portionen]").fill("6");
  await page.getByRole("button", { name: "Umrechnen" }).click();
  await expect(page).toHaveURL(/portionen=6/);
  await expect(page.getByTestId("scaled-ingredients")).toContainText("300");
  await expect(page.getByTestId("scaled-ingredients")).toContainText("≈ 6 × Portion");
});

test("Barrierefreiheit und Responsivität der neuen Seiten", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  const { data: rec } = await service().from("recipes").select("id").eq("organization_id", ctx.orgId).limit(1).maybeSingle();
  const paths = ["/app/ernaehrung/rezepte/import", "/app/ernaehrung/lebensmittel/neu"];
  if (rec) paths.push(`/app/ernaehrung/rezepte/${rec.id}?portionen=4`);
  for (const p of paths) await checkPage(page, p);
});
