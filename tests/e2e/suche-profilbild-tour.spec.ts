import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { coachWithOrg, clientFor, login, service } from "./fixtures";

// 1×1-PNG genügt: der Server prüft die Bytes, schneidet quadratisch zu und speichert als JPEG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

/** Einführungstour beim ersten Login, globale Suche (Strg+K bzw. Lupe) und Profilbild in Kundenakte und Kunden-App. */
test("Tour, Suche und Profilbild im Coach-Portal und in der Kunden-App", async ({ page }, info) => {
  test.setTimeout(150_000);
  const mobile = info.project.name === "mobile";
  const { coach, orgId, memberId } = await coachWithOrg("search-tour");
  const lena = await clientFor(orgId, memberId, "Lenara", "Suchtest");
  await service().from("workout_programs").insert({ organization_id: orgId, name: "Lenara Kraftblock", is_template: true });

  // Tour startet auf der Startseite einmalig von selbst (im Test ausdrücklich erlaubt)
  await page.addInitScript(() => localStorage.setItem("cw-tour-auto", "1"));
  await login(page, coach.email, coach.password);
  await page.goto("/app");
  const tour = page.getByTestId("tour");
  await expect(tour).toBeVisible();
  await expect(tour).toHaveAttribute("data-step", "welcome");
  const a11y = await new AxeBuilder({ page }).include('[data-testid="tour"]').analyze();
  expect(a11y.violations).toEqual([]);
  const seen: string[] = [];
  for (let i = 0; i < 10 && (await tour.isVisible()); i++) {
    seen.push((await tour.getAttribute("data-step"))!);
    await page.getByTestId("tour-next").click();
  }
  expect(seen).toEqual(expect.arrayContaining(["welcome", "nav", "search", "help", "done"]));
  await expect(tour).toHaveCount(0);
  await expect.poll(async () => (await service().from("profiles").select("tours_seen").eq("id", coach.id).single()).data?.tours_seen).toEqual(["coach"]);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(tour).toHaveCount(0);

  // Suche
  if (mobile) await page.getByTestId("search-open-mobile").click();
  else await page.keyboard.press("Control+k");
  const input = page.getByTestId("search-input");
  await expect(input).toBeFocused();
  await input.fill("Lenara");
  const results = page.getByTestId("search-results");
  await expect(results.locator('[data-group="clients"]')).toHaveCount(1);
  await expect(results.locator('[data-group="programs"]')).toContainText("Lenara Kraftblock");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  // Escape schließt die Suche, erneutes Öffnen startet leer
  await input.press("Escape");
  await expect(page.getByTestId("search-dialog")).toHaveCount(0);
  if (mobile) await page.getByTestId("search-open-mobile").click();
  else await page.keyboard.press("Control+k");
  await expect(input).toHaveValue("");
  await input.fill("Lenara");
  await expect(results.locator('[data-group="clients"]')).toHaveCount(1);
  await input.press("Enter");
  await page.waitForURL(`**/app/kunden/${lena.id}`);

  // Profilbild in der Kundenakte
  await page.getByTestId("avatar-input").setInputFiles({ name: "bild.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("avatar-editor").getByTestId("avatar-image")).toBeVisible();
  const fileId = (await service().from("clients").select("avatar_file_id").eq("id", lena.id).single()).data?.avatar_file_id;
  expect(fileId).toBeTruthy();
  const file = (await service().from("files").select("purpose, mime_type, width, height").eq("id", fileId!).single()).data;
  expect(file).toMatchObject({ purpose: "avatar", mime_type: "image/jpeg", width: 512, height: 512 });

  // Kundin: eigene Tour, Profilbild ersetzen; das Bild des Coaches wird dabei gelöscht
  await page.context().clearCookies();
  await login(page, lena.user.email, lena.user.password);
  await page.goto("/kunde");
  await expect(tour).toBeVisible();
  await page.getByTestId("tour-skip").click();
  await expect(tour).toHaveCount(0);
  await page.goto("/kunde/einstellungen");
  await page.getByTestId("avatar-input").setInputFiles({ name: "ich.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Profilbild gespeichert.")).toBeVisible();
  await expect.poll(async () => (await service().from("files").select("id").eq("id", fileId!)).data?.length).toBe(0);
  await page.getByTestId("avatar-remove").click();
  await expect(page.getByText("Profilbild entfernt.")).toBeVisible();
  expect((await service().from("clients").select("avatar_file_id").eq("id", lena.id).single()).data?.avatar_file_id).toBeNull();
  // Tour erneut starten
  await page.getByTestId("tour-restart").click();
  await expect(tour).toBeVisible();
});
