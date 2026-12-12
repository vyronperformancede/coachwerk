import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Laborbefund per KI auslesen gegen einen lokalen Ersatz der Anthropic-API (tests/e2e/support/fake-anthropic.mjs).
 * Läuft nur mit E2E_FAKE_AI_URL (Server dann mit ANTHROPIC_API_KEY=… und ANTHROPIC_BASE_URL=<Ersatz> starten).
 * Optional: SCREENSHOT_DIR für Abnahme-Screenshots.
 */
const FAKE = process.env.E2E_FAKE_AI_URL;
const shots = process.env.SCREENSHOT_DIR;
test.skip(!FAKE, "nur mit E2E_FAKE_AI_URL");
test.afterAll(async () => { await service().from("feature_flags").update({ enabled: false }).in("key", ["module.lab_values", "module.lab_ai"]); });

/** Minimales PDF mit Textebene (Helvetica), wie es Labore als Befund versenden. */
function textPdf(lines: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const stream = `BT /F1 11 Tf 50 790 Td 14 TL ${lines.map((l) => `(${esc(l)}) '`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, "latin1")); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

test("Kunde lässt Laborbefund auslesen, prüft und speichert die Werte", async ({ browser, page }, info) => {
  test.skip(info.project.name !== "desktop", "Ablauf einmal (Desktop für Coach, Smartphone-Kontext für Kunde)");
  test.setTimeout(180_000);
  const s = service();
  await s.from("feature_flags").update({ enabled: true }).in("key", ["module.lab_values", "module.lab_ai"]);
  const { coach, orgId, memberId } = await coachWithOrg("labai-coach");
  await s.from("subscriptions").update({ status: "active" }).eq("organization_id", orgId);
  await s.from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["lab_values", "lab_ai"] });
  const client = await clientFor(orgId, memberId, "Mara", "Lindqvist");

  // 1. Organisation aktiviert die Funktion
  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen#ki-laborbefunde");
  const card = page.locator("#ki-laborbefunde");
  await expect(card.getByText("Nicht aktiviert")).toBeVisible();
  await card.getByLabel(/Ich habe die Hinweise gelesen/).check();
  await card.getByRole("button", { name: "Aktivieren" }).click();
  await expect(card.getByText("Aktiv für deine Organisation")).toBeVisible();
  if (shots) await card.screenshot({ path: `${shots}/1-coach-aktivieren.png` });

  // 2. Kunde willigt ein (Smartphone)
  const ctx = await browser.newContext({ locale: "de-DE", viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cp = await ctx.newPage();
  await login(cp, client.user.email, client.user.password);
  await cp.goto("/kunde/laborwerte");
  const box = cp.locator("#befund-auslesen");
  await expect(box.getByText("Befund hochladen und auslesen lassen")).toBeVisible();
  if (shots) { await box.scrollIntoViewIfNeeded(); await box.screenshot({ path: `${shots}/2-kunde-einwilligung.png` }); }
  await box.getByLabel(/Ich willige ein/).check();
  await box.getByRole("button", { name: "Einwilligen" }).click();
  await expect(box.getByTestId("lab-import")).toBeVisible();

  // 3. PDF mit Textebene hochladen: übertragen wird nur pseudonymisierter Text
  const pdf = textPdf([
    "Labor Nord - Befundbericht", `Patientin: Mara Lindqvist, geb. 14.03.1991`, `E-Mail: ${client.user.email}`, "Entnahme: 03.12.2026",
    "Ferritin 42 ng/ml 30 - 400", "Haemoglobin 14,2 g/dl 13,5 - 17,5", "TSH 2,1 mU/l 0,4 - 4,0", "Vitamin D (25-OH) 18 ng/ml 30 - 100", "CRP <0,5 mg/l < 5,0",
  ]);
  await box.getByTestId("lab-import-file").setInputFiles({ name: "befund.pdf", mimeType: "application/pdf", buffer: pdf });
  const review = box.getByTestId("lab-import-review");
  await expect(review).toBeVisible({ timeout: 30_000 });
  const sent = await (await fetch(`${FAKE}/last`)).json();
  const payload = JSON.stringify(sent.body.messages);
  expect(payload).toContain("Ferritin 42 ng/ml");
  expect(payload).not.toMatch(/Mara|Lindqvist|14\.03\.1991/);
  expect(payload).not.toContain(client.user.email);
  expect(payload).not.toContain("\"document\"");
  expect(sent.body.model).toBe("claude-sonnet-5-5");
  expect(sent.body.output_config.format.type).toBe("json_schema");
  expect(sent.headers["anthropic-beta"]).toContain("server-side-fallback");

  // 4. Prüfschritt: Vorschlag ist vorausgefüllt, nichts ist gespeichert; Kunde korrigiert eine verlesene Zahl und lässt einen Wert weg
  await expect(review.getByLabel("Datum")).toHaveValue("2026-12-03");
  await expect(review.getByTestId("lab-import-row")).toHaveCount(5);
  expect((await s.from("lab_results").select("id").eq("client_id", client.id)).data).toEqual([]);
  const ferritin = review.getByTestId("lab-import-row").filter({ has: cp.locator('input[value="Ferritin"]') });
  await ferritin.getByLabel("Wert", { exact: true }).fill("42");
  const tsh = review.getByTestId("lab-import-row").filter({ has: cp.locator('input[value="TSH"]') });
  await tsh.getByRole("checkbox").uncheck();
  if (shots) await box.screenshot({ path: `${shots}/3-kunde-pruefen.png` });
  await review.getByRole("button", { name: "Geprüft – 4 Werte speichern" }).click();
  await expect(box.getByText("Werte aus dem Befund gespeichert.")).toBeVisible();

  const { data: rows } = await s.from("lab_results").select("marker, value, value_text, unit, ref_low, ref_high, ref_text, measured_on, source, lab_name, file_id")
    .eq("client_id", client.id).order("marker");
  expect(rows!.map((r) => r.marker)).toEqual(["CRP", "Ferritin", "Hämoglobin", "Vitamin D (25-OH)"]);
  expect(rows!.find((r) => r.marker === "Ferritin")).toMatchObject({ value: 42, unit: "ng/ml", ref_low: 30, ref_high: 400, measured_on: "2026-12-03", source: "lab_report", lab_name: "Labor Nord" });
  expect(rows!.find((r) => r.marker === "CRP")).toMatchObject({ value: null, value_text: "<0,5", ref_text: "< 5,0" });
  expect(rows!.every((r) => r.file_id)).toBe(true);
  await expect(cp.getByRole("heading", { name: "Ferritin" })).toBeVisible();
  if (shots) { await cp.getByRole("heading", { name: "Ferritin" }).scrollIntoViewIfNeeded(); await cp.screenshot({ path: `${shots}/4-kunde-gespeichert.png` }); }
  // Fragezeichen mit kurzer Erklärung je bekanntem Blutwert
  await cp.getByRole("button", { name: "Was bedeutet Ferritin?" }).click();
  await expect(cp.getByRole("note")).toContainText("Speichereiweiß für Eisen");
  if (shots) {
    await cp.getByRole("heading", { name: "Ferritin" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await cp.screenshot({ path: `${shots}/5-kunde-erklaerung.png` });
  }
  await cp.keyboard.press("Escape");
  await expect(cp.getByRole("note")).toHaveCount(0);

  // 5. Foto: wird verkleinert als Bild übertragen; Verwerfen löscht den Befund wieder
  const photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#ffffff" } }).jpeg().toBuffer();
  await box.getByTestId("lab-import-file").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(box.getByTestId("lab-import-review")).toBeVisible({ timeout: 30_000 });
  const sentImg = await (await fetch(`${FAKE}/last`)).json();
  expect(sentImg.body.messages[0].content[0]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/jpeg" } });
  const before = (await s.from("files").select("id").eq("client_id", client.id).eq("purpose", "lab_report")).data!.length;
  await box.getByRole("button", { name: "Verwerfen" }).click();
  await expect.poll(async () => (await s.from("files").select("id").eq("client_id", client.id).eq("purpose", "lab_report")).data!.length).toBe(before - 1);

  // Kontingent zählt nur Funktion + Zeitpunkt; Coach sieht ohne Freigabe nichts
  expect((await s.from("ai_usage_events").select("feature").eq("organization_id", orgId)).data).toEqual([{ feature: "lab_import" }, { feature: "lab_import" }]);
  expect((await coach.client.from("lab_results").select("id").eq("client_id", client.id)).data).toEqual([]);
  await ctx.close();
});
