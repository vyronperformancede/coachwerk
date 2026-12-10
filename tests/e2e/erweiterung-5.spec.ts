import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 5a: Import-Assistent (synthetische Dateien). */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p5-coach");
  const vera = await clientFor(orgId, memberId, "Vera", "Vorhanden");
  await service().from("clients").update({ email: "vera@example.org" }).eq("id", vera.id);
  return { coach, orgId, vera };
}
test.beforeAll(async () => { ctx = await setup(); });

const csv = (s: string) => ({ name: "export.csv", mimeType: "text/csv", buffer: Buffer.from(s, "utf-8") });

test("Kunden importieren: Zuordnung, Dubletten, Fehler, Rückgängig", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/import");
  await page.getByLabel("Was wird importiert?").selectOption("clients");
  await page.getByLabel("Datei").setInputFiles(csv("Name;E-Mail;Start Date\nIda Import;ida@example.org;01.03.2026\nVera Vorhanden;VERA@example.org;\n;kaputt;\nOle Ohne;;2026-02-30\n"));
  await page.getByRole("button", { name: "Hochladen und prüfen" }).click();
  await expect(page).toHaveURL(/\/app\/import\/[0-9a-f-]{36}/);
  await expect(page.getByLabel(/^Vollständiger Name/)).toHaveValue("0");
  const preview = page.getByTestId("import-preview");
  await expect(preview).toContainText("Bereit");
  await expect(preview).toContainText("Dublette (E-Mail)");
  await expect(preview).toContainText("E-Mail: ungültig");
  await expect(preview).toContainText("Coaching-Start: ungültig");
  await expect(page.getByText("1 Zeilen werden importiert.")).toBeVisible();
  await page.getByRole("button", { name: "Jetzt importieren" }).click();
  await expect(page.getByText(/^1 Zeilen importiert/)).toBeVisible();
  const { data: ida } = await service().from("clients").select("id, coaching_start").eq("organization_id", ctx.orgId).eq("email", "ida@example.org");
  expect(ida).toHaveLength(1);
  expect(ida![0].coaching_start).toBe("2026-03-01");
  await page.reload();
  await page.getByRole("button", { name: "Import rückgängig machen" }).click();
  await expect(page.getByText(/1 Datensätze entfernt, 0 beibehalten/)).toBeVisible();
  expect((await service().from("clients").select("id").eq("organization_id", ctx.orgId).eq("email", "ida@example.org")).data).toEqual([]);
});

test("Messwerte aus JSON importieren", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/import");
  await page.getByLabel("Was wird importiert?").selectOption("measurements");
  const json = JSON.stringify([{ email: "vera@example.org", datum: "2026-01-05", gewicht: "71,4", taille: 74 }, { email: "niemand@example.org", datum: "2026-01-05", gewicht: 60 }]);
  await page.getByLabel("Datei").setInputFiles({ name: "werte.json", mimeType: "application/json", buffer: Buffer.from(json) });
  await page.getByRole("button", { name: "Hochladen und prüfen" }).click();
  await expect(page.getByTestId("import-preview")).toContainText("Kunde nicht gefunden");
  await page.getByRole("button", { name: "Jetzt importieren" }).click();
  await expect(page.getByText(/^1 Zeilen importiert/)).toBeVisible();
  const { data } = await service().from("body_measurements").select("metric_key, value, source").eq("client_id", ctx.vera.id).order("metric_key");
  expect(data).toEqual([{ metric_key: "waist", value: 74, source: "import" }, { metric_key: "weight", value: 71.4, source: "import" }]);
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

test("Barrierefreiheit und Responsivität", async ({ page }) => {
  test.setTimeout(120_000);
  const { data: draft } = await service().from("import_jobs").insert({
    organization_id: ctx.orgId, created_by: ctx.coach.id, entity: "clients", file_name: "entwurf.csv", format: "csv",
    headers: ["Vorname", "Nachname"], rows: [["Anna", "A"]], row_count: 1, mapping: { first_name: 0, last_name: 1 },
  }).select("id").single();
  await login(page, ctx.coach.email, ctx.coach.password);
  for (const path of ["/app/import", `/app/import/${draft!.id}`]) await checkPage(page, path);
});
