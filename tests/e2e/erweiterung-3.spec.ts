import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login } from "./fixtures";

/** Erweiterung Paket 3: Videoanalyse und Bildschirmaufnahme (synthetisches Testvideo, simulierte Bildschirmfreigabe). */
test.describe.configure({ mode: "serial" });
const SAMPLE = path.join(__dirname, "..", "fixtures", "sample.mp4");

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p3-coach");
  const mia = await clientFor(orgId, memberId, "Mia", "Motion");
  return { coach, orgId, mia, analysisUrl: "" };
}
test.beforeAll(async () => { ctx = await setup(); });

/** Ersetzt die Bildschirmfreigabe durch einen Canvas-Stream (kein echter Bildschirm im Testbrowser). */
async function fakeDisplay(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement("canvas"); c.width = 640; c.height = 360;
      const g = c.getContext("2d")!; let i = 0;
      setInterval(() => { g.fillStyle = `hsl(${(i += 7) % 360} 60% 40%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = "#fff"; g.font = "40px sans-serif"; g.fillText(String(i), 40, 80); }, 33);
      return c.captureStream(30);
    };
  });
}

test("Coach: Video hochladen, markieren, kommentieren, freigeben", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto(`/app/videoanalyse/neu?kunde=${ctx.mia.id}`);
  await page.getByLabel("Video", { exact: true }).setInputFiles(SAMPLE);
  await page.getByRole("button", { name: "Hochladen und öffnen" }).click();
  await expect(page).toHaveURL(/\/app\/videoanalyse\/[0-9a-f-]{36}/, { timeout: 30_000 });
  ctx.analysisUrl = page.url();
  const video = page.getByTestId("video-main");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 15_000 }).toBeGreaterThan(0);

  // Linie zeichnen
  await page.getByRole("button", { name: "Linie" }).click();
  const box = (await page.getByTestId("stage-main").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 5 });
  await page.mouse.up();
  // Winkel mit drei Klicks
  await page.getByRole("button", { name: "Winkel" }).click();
  for (const [x, y] of [[0.2, 0.2], [0.5, 0.5], [0.8, 0.2]]) await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  // Kommentar mit Zeitstempel
  await page.getByLabel("Kommentar", { exact: true }).fill("Knie stabil halten");
  await page.getByRole("button", { name: "Kommentieren" }).click();
  const list = page.getByTestId("annotation-list");
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list).toContainText("Knie stabil halten");
  await expect(list).toContainText("°");

  // Einzelbild vor, Tempo
  await page.getByRole("button", { name: "Ein Bild vor" }).click();
  await page.getByLabel("Tempo").selectOption("0.25");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(0.25);

  await page.getByLabel("Zusammenfassung für den Kunden").fill("Gute Tiefe, Knie stabil halten.");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert.")).toBeVisible();
  await page.getByRole("button", { name: "Für Kunden freigeben" }).click();
  await expect(page.getByRole("button", { name: "Freigabe zurückziehen" })).toBeVisible();
  // Nach Neuladen bleiben Markierungen erhalten
  await page.reload();
  await expect(page.getByTestId("annotation-list").getByRole("listitem")).toHaveCount(3);
});

test("Coach: Bildschirmaufnahme mit Prüfung vor dem Versand", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await fakeDisplay(page);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto(`/app/videos/aufnahme?kunde=${ctx.mia.id}`);
  await page.getByLabel("Mikrofon aufnehmen").uncheck();
  await page.getByRole("button", { name: "Aufnahme vorbereiten" }).click();
  await expect(page.getByText("Dein Browser fragt gleich nach diesen Freigaben:")).toBeVisible();
  await page.getByRole("button", { name: "Aufnahme starten" }).click();
  await expect(page.getByText("Aufnahme läuft")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Pausieren" }).click();
  await expect(page.getByText("Pausiert")).toBeVisible();
  await page.getByRole("button", { name: "Fortsetzen" }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Beenden" }).click();
  await expect(page.getByTestId("recording-preview")).toBeVisible();
  await page.getByRole("button", { name: "Privat hochladen" }).click();
  await expect(page).toHaveURL(/\/app\/videos\/aufnahme\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await expect(page.getByText("noch nicht sichtbar")).toBeVisible();
  await page.getByRole("button", { name: "An Kunden senden" }).click();
  await expect(page.getByText(/Gesendet am/)).toBeVisible();
});

test("Kunde: Analyse und Erklärvideo ansehen, eigenes Video einreichen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.mia.user.email, ctx.mia.user.password);
  await page.goto("/kunde/videos");
  const list = page.getByTestId("client-video-list");
  await expect(list.getByRole("link")).toHaveCount(2);
  await list.getByRole("link", { name: /Technikanalyse/ }).first().click();
  await expect(page.getByText("Gute Tiefe, Knie stabil halten.")).toBeVisible();
  await expect(page.getByTestId("annotation-list")).toContainText("Knie stabil halten");
  await expect(page.getByRole("button", { name: "Linie" })).toHaveCount(0);
  await page.goto("/kunde/videos");
  await page.getByRole("main").getByRole("link", { name: /Erklärvideo/ }).click();
  await expect(page.getByTestId("recording-video")).toBeVisible();

  await page.goto("/kunde/videos");
  await page.getByLabel("Worum geht es?").fill("Kreuzheben 100 kg");
  await page.getByLabel("Video", { exact: true }).setInputFiles(SAMPLE);
  await page.getByRole("button", { name: "Video senden" }).click();
  await expect(page.getByText("Danke! Dein Coach wurde benachrichtigt.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Wartet auf Analyse")).toBeVisible();
});

test("Coach sieht Anfrage; Barrierefreiheit und Responsivität", async ({ page }, info) => {
  test.setTimeout(150_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  if (info.project.name === "desktop") {
    await page.goto("/app/videos");
    await expect(page.getByTestId("analysis-list").getByRole("link").first()).toContainText("Kreuzheben 100 kg");
  }
  const check = async (p: string) => {
    await page.goto(p);
    await expect(page.locator("main")).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${p} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), p).toBeLessThanOrEqual(1);
  };
  for (const p of ["/app/videos", "/app/videos?tab=aufnahmen", "/app/videos?tab=speicher", "/app/videoanalyse/neu", "/app/videos/aufnahme", ctx.analysisUrl.replace(/^https?:\/\/[^/]+/, "")]) if (p) await check(p);
  await page.context().clearCookies();
  await login(page, ctx.mia.user.email, ctx.mia.user.password);
  await check("/kunde/videos");
});
