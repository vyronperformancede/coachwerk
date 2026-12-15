import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { coachWithOrg, login, service } from "./fixtures";
import { createE2EUser } from "./admin-setup";

/** Erweiterung Paket 8b (§33): Zusatzpakete und Preisvarianten über den Super-Admin, Anzeige im Abo-Bereich. */
test.describe.configure({ mode: "serial" });

test("Super-Admin legt Zusatzpaket und Einführungspreis an; die Organisation sieht beides", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(150_000);
  const { coach } = await coachWithOrg("p8b-coach");
  const sfx = randomUUID().replace(/-/g, "").slice(0, 8);
  const { data: plan } = await service().from("subscription_plans").select("id, name").eq("is_public", true).eq("contact_sales", false).is("archived_at", null).order("sort").limit(1).single();

  const sa = await createE2EUser("p8b-admin", { superAdmin: true });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page).not.toHaveURL(/\/login/);

  await page.goto("/admin/tarife");
  // Zusatzpaket anlegen
  const newAddon = page.locator("form").filter({ has: page.getByRole("button", { name: "Zusatzpaket anlegen" }) });
  await newAddon.getByLabel("Schlüssel").fill(`video_${sfx}`);
  await newAddon.getByLabel("Name").fill(`Video Plus ${sfx}`);
  await newAddon.getByLabel("+ Videospeicher (MB)").fill("5000");
  await newAddon.getByRole("button", { name: "Zusatzpaket anlegen" }).click();
  await expect(newAddon.getByText("Zusatzpaket gespeichert.")).toBeVisible();

  // Einführungspreis: ohne Stripe-Preis nicht aktivierbar
  const card = page.getByRole("group", { name: `Preisvarianten: ${plan!.name}` });
  await card.getByText("Neue Preisvariante").click();
  const vf = card.locator("form").filter({ has: page.getByRole("button", { name: "Preisvariante anlegen" }) });
  await vf.getByLabel("Bezeichnung").fill(`Start-Angebot ${sfx}`);
  await vf.getByLabel("Preis (EUR)").fill("1");
  await vf.getByLabel(/Aktiv/).check();
  await vf.getByRole("button", { name: "Preisvariante anlegen" }).click();
  await expect(vf.getByText(/Stripe-Preis-ID/).first()).toBeVisible();
  // Nach dem Absenden setzt React das Formular zurück – abwarten, dann alles erneut eintragen
  await expect(vf.getByLabel("Bezeichnung")).toHaveValue("");
  await vf.getByLabel("Bezeichnung").fill(`Start-Angebot ${sfx}`);
  await vf.getByLabel("Preis (EUR)").fill("1");
  await vf.getByLabel(/Aktiv/).check();
  await vf.getByRole("textbox", { name: "Stripe-Preis-ID" }).fill(`price_e2e${sfx}`);
  await vf.getByRole("button", { name: "Preisvariante anlegen" }).click();
  await expect(vf.getByText("Preisvariante gespeichert.")).toBeVisible();

  // Zuweisung an die Organisation
  await page.goto("/admin/organisationen");
  await page.getByLabel("Name oder Kürzel").fill("Studio p8b-coach");
  await page.getByRole("button", { name: "Suchen" }).click();
  const org = page.getByRole("listitem").filter({ hasText: coach.email }).first();
  await org.getByText("Zusatzpakete und Bestandskundenpreis").click();
  await org.getByLabel("Zusatzpaket", { exact: true }).selectOption({ label: `Video Plus ${sfx}` });
  await org.getByLabel("Anzahl").fill("2");
  await org.getByRole("button", { name: "Zuweisen" }).click();
  await expect(org.getByText("Zusatzpaket zugewiesen.")).toBeVisible();

  // Sicht der Organisation
  const ctx = await browser.newContext();
  const cp = await ctx.newPage();
  await login(cp, coach.email, coach.password);
  await cp.goto("/app/einstellungen/abo");
  await expect(cp.getByRole("heading", { name: "Deine Zusatzpakete" })).toBeVisible();
  await expect(cp.getByText(`2 × Video Plus ${sfx}`)).toBeVisible();
  await expect(cp.getByText(`Start-Angebot ${sfx}`)).toBeVisible();
  await expect(cp.getByText("Videospeicher (MB)").first()).toBeVisible();
  const result = await new AxeBuilder({ page: cp }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  await ctx.close();

  // Aufräumen: Testvariante entfernen, damit andere Tests den Standardpreis sehen
  await service().from("plan_price_variants").delete().eq("stripe_price_id", `price_e2e${sfx}`);
});
