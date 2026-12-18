import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Kunden/Selbst-Tracker ohne Lebensmittel in der Organisation finden Produkte über die Lebensmitteldatenbank.
 * Erwartet einen Open-Food-Facts-Mock unter OPEN_FOOD_FACTS_BASE_URL (Produkt „Haferflocken zart“, 372 kcal/100 g).
 */
test("Grunddatenbank: Haferflocken erscheinen beim Tippen und lassen sich mit Portion eintragen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { orgId, memberId } = await coachWithOrg("bls-search");
  const { user } = await clientFor(orgId, memberId, "Bea", "Basis");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Haferflocken");
  await expect(dialog.getByText("Grundnahrungsmittel", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Haferflocken 348 kcal/ })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-1-suche.png` });
  await dialog.getByRole("button", { name: /^Haferflocken 348 kcal/ }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("1");
  await expect(dialog.getByRole("button", { name: "1 Portion (40 g)" })).toHaveAttribute("aria-pressed", "true");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-2-menge.png` });
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("139.2 kcal").or(page.getByTestId("slot-breakfast").getByText("139 kcal")).first()).toBeVisible();

  // Danach ist es ein eigenes Lebensmittel (kein Duplikat bei erneuter Auswahl)
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack 1 hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Haferfl");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Haferflocken 348 kcal/ })).toHaveCount(1);

  // Tippfehler und Türkisch
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Brokoli");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Brokkoli \d/ })).toBeVisible();
});

test("Leere Organisation: Markenprodukt über die Lebensmitteldatenbank finden und eintragen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile" || !process.env.E2E_OFF_MOCK);
  const { orgId, memberId } = await coachWithOrg("off-search");
  const { user } = await clientFor(orgId, memberId, "Hanna", "Hafer");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Testmühle");
  await expect(dialog.getByText("Nichts gefunden.", { exact: false })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/1-suche-leer.png` });
  await dialog.getByRole("button", { name: /Markenprodukte online suchen/ }).click();
  await expect(dialog.getByText("Markenprodukte (Open Food Facts)")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2-datenbank-treffer.png` });
  await dialog.getByRole("button", { name: /^Haferflocken zart/ }).first().click();
  await dialog.getByRole("button", { name: "Gramm" }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("40");
  await dialog.getByLabel("Menge").fill("50");
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("186 kcal").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/3-eingetragen.png` });

  // Danach ist das Produkt eigenes Lebensmittel und erscheint sofort bei der normalen Suche
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack 1 hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Testmühle");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Haferflocken zart Testmühle/ })).toBeVisible();
});

test("Coach: Grundnahrungsmittel als Rezeptzutat übernehmen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const { coach } = await coachWithOrg("bls-coach");
  await login(page, coach.email, coach.password);
  await page.goto("/app/ernaehrung/rezepte/neu");
  await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Lebensmittel suchen …").fill("Banane");
  await picker.getByRole("button", { name: /^Banane 79 kcal/ }).click();
  await expect(picker.getByTestId("item-quantity")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-3-coach-rezept.png` });
  await picker.getByRole("button", { name: /Hinzufügen/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Banane").first()).toBeVisible();
});

test("Tagebuch: Tagesziel, Ein-Tipp-Plus, Portion ändern, Schnelleintrag, Zuletzt und Mahlzeit von gestern", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { orgId, memberId } = await coachWithOrg("diary-v2");
  const { user } = await clientFor(orgId, memberId, "Toni", "Tagebuch");
  await login(page, user.email, user.password);

  // Eigenes Tagesziel
  await page.goto("/kunde/ernaehrung/einstellungen");
  await page.locator("input[name=kcal_goal]").fill("2000");
  await page.locator("input[name=protein_goal_g]").fill("150");
  await page.getByRole("button", { name: "Ziele speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.")).toBeVisible();
  await page.goto("/kunde/ernaehrung");
  await expect(page.getByTestId("ring-value")).toHaveText("2.000");

  // Gestern: Schnelleintrag (nur Kalorien) im Frühstück
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  await page.goto(`/kunde/ernaehrung?date=${yesterday}`);
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Nur Kalorien eintragen" }).click();
  await dialog.getByLabel("Bezeichnung (optional)").fill("Bäckerei");
  await dialog.getByLabel("Kalorien (kcal)").fill("300");
  await dialog.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("300 kcal").first()).toBeVisible();

  // Heute: Ein-Tipp-Plus aus der Suche (übliche Portion 40 g)
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Haferflocken");
  await dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" }).click();
  const breakfast = page.getByTestId("slot-breakfast");
  await expect(breakfast.getByText("1 × 1 Portion", { exact: false })).toBeVisible();
  await expect(page.getByTestId("ring-value")).toHaveText("1.861");

  // Portion ändern: 3 × 1 EL
  await breakfast.getByRole("button", { name: "Eintrag bearbeiten: Haferflocken" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "1 EL (10 g)" }).click();
  await dialog.getByRole("button", { name: "Mehr" }).click();
  await dialog.getByRole("button", { name: "Mehr" }).click();
  await expect(dialog.getByText("= 30 g")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-portion.png` });
  await dialog.getByRole("button", { name: "Änderung speichern" }).click();
  await expect(breakfast.getByText("3 × 1 EL", { exact: false })).toBeVisible();
  await expect(breakfast.getByText("104 kcal").first()).toBeVisible();

  // Mahlzeit von gestern übernehmen
  await breakfast.getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-hinzufuegen.png` });
  await dialog.getByRole("button", { name: "Frühstück von gestern" }).click();
  await expect(breakfast.getByText("Bäckerei")).toBeVisible();

  // Zuletzt verwendet: Ein-Tipp-Plus übernimmt die zuletzt gewählte Menge
  await page.getByTestId("slot-lunch").getByRole("button", { name: /Zu Mittagessen hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Zuletzt" }).click();
  await dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" }).click();
  await expect(page.getByTestId("slot-lunch").getByText("3 × 1 EL", { exact: false })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-tagebuch.png`, fullPage: true });
});

test("Markenprodukte aus dem lokalen Auszug erscheinen beim Tippen und per Barcode", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { error } = await service().from("brand_foods").upsert([
    { barcode: "40000000801", name: "Prüfmüsli Beere", brand: "Prüfhof", unit: "g", kcal: 380, protein_g: 9, carbs_g: 62, fat_g: 8, fiber_g: 8, serving_size: 50, serving_label: "1 Schale (50 g)", sold_de: true, sold_tr: false, scans: 30 },
  ]);
  expect(error).toBeNull();
  const { orgId, memberId } = await coachWithOrg("brand-local");
  const { user } = await clientFor(orgId, memberId, "Mara", "Marke");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("prüfhof beere");
  await expect(dialog.getByText("Markenprodukte", { exact: true })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/off-1-suche.png` });
  await dialog.getByRole("button", { name: /^Prüfmüsli Beere Prüfhof/ }).click();
  await expect(dialog.getByRole("button", { name: "1 Schale (50 g)" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("190 kcal").first()).toBeVisible();

  // Barcode wird zuerst im lokalen Auszug gesucht (kein Aufruf bei Open Food Facts nötig)
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack 1 hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("40000000801");
  await page.getByRole("dialog").getByRole("button", { name: "Barcode suchen" }).click();
  await expect(page.getByRole("dialog").getByText("Prüfmüsli Beere")).toBeVisible();
});

/** EAN-13 mit Prüfziffer aus 12 Ziffern. */
function ean13(base12: string) {
  const sum = [...base12].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (sum % 10)) % 10);
}

test("Barcode-Scanner erkennt EAN-13 per Kamera ohne nativen BarcodeDetector (wie auf dem iPhone)", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const code = ean13("400000000802");
  const { error } = await service().from("brand_foods").upsert([
    { barcode: code, name: "Scanmüsli Nuss", brand: "Prüfhof", unit: "g", kcal: 400, protein_g: 10, carbs_g: 60, fat_g: 12, fiber_g: 7, serving_size: 50, serving_label: "1 Schale (50 g)", sold_de: true, sold_tr: false, scans: 5 },
  ]);
  expect(error).toBeNull();
  // Kamera simulieren: Canvas mit gezeichnetem EAN-13 als Videostream; nativen BarcodeDetector entfernen (Safari hat keinen)
  await page.addInitScript((digits: string) => {
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
    const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
    const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
    const R = L.map((p) => [...p].map((b) => (b === "0" ? "1" : "0")).join(""));
    const PAR = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
    const d = [...digits].map(Number);
    let bits = "101";
    for (let i = 1; i <= 6; i++) bits += (PAR[d[0]][i - 1] === "L" ? L : G)[d[i]];
    bits += "01010";
    for (let i = 7; i <= 12; i++) bits += R[d[i]];
    bits += "101";
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext("2d")!;
      const draw = () => {
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = "#000";
        const w = 4, x0 = (640 - bits.length * w) / 2;
        [...bits].forEach((b, i) => { if (b === "1") ctx.fillRect(x0 + i * w, 80, w, 200); });
      };
      draw();
      setInterval(draw, 100);
      return canvas.captureStream(10);
    };
  }, code);
  const { orgId, memberId } = await coachWithOrg("scan-zxing");
  const { user } = await clientFor(orgId, memberId, "Sina", "Scan");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Barcode scannen" }).click();
  await expect(dialog.getByTestId("scanner-video")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/scanner.png` });
  // ZXing-WebAssembly erkennt den Code, das Produkt öffnet sich in der Portionsauswahl
  await expect(dialog.getByText("Scanmüsli Nuss")).toBeVisible({ timeout: 20_000 });
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("Scanmüsli Nuss")).toBeVisible();
});

test("Wochenauswertung zeigt Durchschnitt, Makros, Nährstoffe und häufigste Lebensmittel", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { orgId, memberId } = await coachWithOrg("week-analysis");
  const { user, id: clientId } = await clientFor(orgId, memberId, "Wanda", "Woche");
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const rows = [1, 2].map(() => ({
    id: crypto.randomUUID(), organization_id: orgId, client_id: clientId, log_date: today, slot: "breakfast", name: "Wochenhafer",
    amount: 100, unit: "g", kcal: 400, protein_g: 20, carbs_g: 60, fat_g: 8, fiber_g: 10,
  }));
  expect((await service().from("nutrition_logs").insert(rows)).error).toBeNull();
  expect((await service().from("water_logs").upsert({ client_id: clientId, organization_id: orgId, log_date: today, ml: 2500 })).error).toBeNull();
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByRole("link", { name: "Wochenauswertung" }).first().click();
  await expect(page.getByRole("heading", { name: "Diese Woche" })).toBeVisible();
  await expect(page.getByTestId("week-summary")).toContainText("Ø 800 kcal/Tag");
  await expect(page.getByTestId("week-summary")).toContainText("1 von 7 Tagen eingetragen");
  await expect(page.getByTestId("week-fiber")).toHaveText("20 g");
  await expect(page.getByTestId("week-water")).toHaveText("2,5 l");
  await expect(page.getByTestId("week-macros")).toContainText("%");
  await expect(page.getByTestId("week-top")).toContainText("Wochenhafer 2×");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/woche.png`, fullPage: true });
  // Barrierefreiheit und kein seitliches Scrollen auf dem Handy
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
