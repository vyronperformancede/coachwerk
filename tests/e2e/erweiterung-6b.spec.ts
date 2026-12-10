import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/** Erweiterung Paket 6b: API-Schlüssel, REST-API v1 (Testmodus), Webhooks, Protokoll. */
test.describe.configure({ mode: "serial" });

let ctx: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const { coach, orgId, memberId } = await coachWithOrg("p6b-coach");
  await service().from("organization_entitlement_overrides").upsert({ organization_id: orgId, extra_features: ["integrations"] });
  const real = await clientFor(orgId, memberId, "Rita", "Real");
  const demoId = crypto.randomUUID();
  await service().from("clients").insert({ id: demoId, organization_id: orgId, first_name: "Dora", last_name: "Demo", status: "prospect", is_demo: true });
  return { coach, orgId, real, demoId, key: "", webhookId: "" };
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

test("Testschlüssel erstellen und API im Testmodus nutzen", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.getByRole("link", { name: "API & Webhooks" }).first().click();
  await expect(page).toHaveURL(/\/app\/integrationen$/);
  await page.getByText("Neuen Schlüssel erstellen").click();
  await page.getByLabel("Bezeichnung").fill("Zapier Test");
  await page.getByRole("checkbox", { name: /^clients:write/ }).check();
  await page.getByRole("button", { name: "Schlüssel erstellen" }).click();
  const shown = page.getByTestId("new-api-key");
  await expect(shown).toHaveText(/^vyr_test_[A-Za-z0-9]{8}_[A-Za-z0-9]{40}$/);
  ctx.key = (await shown.textContent())!;
  const { data: stored } = await service().from("api_keys").select("prefix, key_hash, mode").eq("organization_id", ctx.orgId).single();
  expect(ctx.key.startsWith(stored!.prefix)).toBe(true);
  expect(stored!.key_hash).not.toContain(ctx.key.slice(-40));

  const auth = { Authorization: `Bearer ${ctx.key}` };
  expect((await request.get("/api/v1/me")).status()).toBe(401);
  expect((await request.get("/api/v1/me", { headers: { Authorization: "Bearer vyr_test_AAAAAAAA_" + "a".repeat(40) } })).status()).toBe(401);
  const me = await request.get("/api/v1/me", { headers: auth });
  expect(me.status()).toBe(200);
  expect(await me.json()).toMatchObject({ mode: "test", api_version: "1" });
  expect(me.headers()["x-ratelimit-limit"]).toBe("120");

  const list = await (await request.get("/api/v1/clients", { headers: auth })).json();
  expect(list.data.map((c: { id: string }) => c.id)).toEqual([ctx.demoId]);
  expect(list.data[0]).not.toHaveProperty("goals");
  expect((await request.get(`/api/v1/clients/${ctx.real.id}`, { headers: auth })).status()).toBe(404);

  const created = await request.post("/api/v1/clients", { headers: auth, data: { first_name: "Api", last_name: "Kunde", email: "api@example.org", tags: ["zapier"] } });
  expect(created.status()).toBe(201);
  const c = (await created.json()).data;
  expect(c).toMatchObject({ first_name: "Api", status: "prospect", tags: ["zapier"] });
  expect((await service().from("clients").select("is_demo").eq("id", c.id).single()).data!.is_demo).toBe(true);
  expect((await request.post("/api/v1/clients", { headers: auth, data: { first_name: "", goals: "x" } })).status()).toBe(422);
  const patched = await request.patch(`/api/v1/clients/${c.id}`, { headers: auth, data: { tags: ["zapier", "neu"] } });
  expect((await patched.json()).data.tags).toEqual(["zapier", "neu"]);
  const forbidden = await request.post("/api/v1/tasks", { headers: auth, data: { title: "x", client_id: ctx.demoId } });
  expect(forbidden.status()).toBe(403);
  expect((await forbidden.json()).error.code).toBe("insufficient_scope");
  const spec = await (await request.get("/api/v1/openapi.json")).json();
  expect(spec.openapi).toBe("3.1.0");
  expect(Object.keys(spec.paths)).toContain("/clients/{id}");

  await page.reload();
  const logs = page.getByTestId("api-logs");
  await expect(logs).toContainText("GET /api/v1/clients/:id");
  await expect(logs).toContainText("POST /api/v1/tasks");
  await expect(logs).not.toContainText(ctx.real.id);

  // Widerrufen → 401
  await page.getByRole("button", { name: "Schlüssel Zapier Test widerrufen" }).click();
  await expect(page.getByRole("button", { name: "Schlüssel Zapier Test widerrufen" })).toHaveCount(0);
  expect((await request.get("/api/v1/me", { headers: auth })).status()).toBe(401);
});

test("Webhook anlegen, Testereignis einreihen, interne Ziele sperren", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  await page.goto("/app/integrationen");
  await page.getByText("Neuen Webhook anlegen").click();
  await page.getByLabel("Ziel-Adresse (HTTPS)").fill("https://127.0.0.1/hook");
  await page.getByRole("checkbox", { name: "client.created" }).check();
  await page.getByRole("button", { name: "Webhook anlegen" }).click();
  await expect(page.getByText("Interne oder lokale Adressen sind nicht erlaubt.")).toBeVisible();
  await page.getByLabel("Ziel-Adresse (HTTPS)").fill("https://hooks.example.org/vyron");
  await page.getByRole("checkbox", { name: "client.created" }).check();
  await page.getByRole("button", { name: "Webhook anlegen" }).click();
  await expect(page).toHaveURL(/\/app\/integrationen\/webhooks\/[0-9a-f-]{36}\?neu=1/);
  ctx.webhookId = page.url().match(/webhooks\/([0-9a-f-]{36})/)![1];
  await page.getByText("Geheimnis anzeigen").click();
  await expect(page.getByTestId("webhook-secret")).toHaveText(/^whsec_/);
  await page.getByRole("button", { name: "Testereignis senden" }).click();
  await expect(page.getByText(/Testereignis eingereiht/)).toBeVisible();
  await expect(page.getByTestId("webhook-deliveries")).toContainText("ping");
  // Demo-Kunde → Test-Webhook erhält Ereignis
  await service().from("clients").insert({ organization_id: ctx.orgId, first_name: "Neo", status: "prospect", is_demo: true });
  await page.reload();
  await expect(page.getByTestId("webhook-deliveries")).toContainText("client.created");
});

test("Barrierefreiheit und Responsivität der neuen Seiten", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, ctx.coach.email, ctx.coach.password);
  const paths = ["/app/integrationen"];
  if (ctx.webhookId) paths.push(`/app/integrationen/webhooks/${ctx.webhookId}`);
  for (const p of paths) await checkPage(page, p);
});
