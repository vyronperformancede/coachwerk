import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Runde 4 Ernährung: per Link importierte Rezepte, Preise für den Protein-Preis-Rechner. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["s2-owner", "s2-coach", "s2-client", "s2-client2", "s2-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "S2 A", p_slug: slug("s2-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "S2 B", p_slug: slug("s2-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

const recipe = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(), organization_id: org, client_id: clientRow, source_url: "https://example.org/rezept", name: "Linsen-Curry",
  servings: 4, ingredients: ["200 g Linsen"], steps: ["Kochen."], kcal: 420, protein_g: 22, ...over,
});

describe("Importierte Rezepte", () => {
  it("Kunde speichert; nur https, Listen begrenzt", async () => {
    expect((await client.client.from("client_imported_recipes").insert(recipe())).error).toBeNull();
    expect((await client.client.from("client_imported_recipes").insert(recipe({ source_url: "http://example.org" }))).error).not.toBeNull();
    expect((await client.client.from("client_imported_recipes").insert(recipe({ ingredients: ["x".repeat(201)] }))).error).not.toBeNull();
    expect((await client.client.from("client_imported_recipes").insert(recipe({ steps: Array(41).fill("a") }))).error).not.toBeNull();
  });
  it("Coach liest, schreibt nicht; andere sehen nichts; fremder Kunde kann nicht anlegen", async () => {
    expect((await coach.client.from("client_imported_recipes").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
    expect((await coach.client.from("client_imported_recipes").insert(recipe())).error).not.toBeNull();
    for (const u of [otherClient, foreignOwner]) expect((await u.client.from("client_imported_recipes").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    expect((await otherClient.client.from("client_imported_recipes").insert(recipe())).error).not.toBeNull();
  });
  it("Quelle und Kunde bleiben beim Bearbeiten", async () => {
    const { data } = await client.client.from("client_imported_recipes").select("id").eq("client_id", clientRow).single();
    expect((await client.client.from("client_imported_recipes").update({ source_url: "https://evil.example", client_id: otherRow }).eq("id", data!.id)).error).not.toBeNull();
    expect((await client.client.from("client_imported_recipes").update({ kcal: 400 }).eq("id", data!.id)).error).toBeNull();
    expect((await admin().from("client_imported_recipes").select("source_url, client_id, kcal").eq("id", data!.id).single()).data)
      .toEqual({ source_url: "https://example.org/rezept", client_id: clientRow, kcal: 400 });
  });
});

describe("Protein-Preise", () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: randomUUID(), organization_id: org, client_id: clientRow, name: "Skyr", protein_per_100: 11, pack_g: 450, price_cents: 129, ...over });
  it("Kunde speichert, unsinnige Werte scheitern", async () => {
    expect((await client.client.from("client_food_prices").insert(row())).error).toBeNull();
    expect((await client.client.from("client_food_prices").insert(row({ protein_per_100: 120 }))).error).not.toBeNull();
    expect((await client.client.from("client_food_prices").insert(row({ price_cents: 0 }))).error).not.toBeNull();
  });
  it("Coach liest, andere nicht; höchstens 60 je Kunde", async () => {
    expect((await coach.client.from("client_food_prices").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
    for (const u of [otherClient, foreignOwner]) expect((await u.client.from("client_food_prices").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    expect((await admin().from("client_food_prices").insert(Array.from({ length: 59 }, () => row()))).error).toBeNull();
    expect((await client.client.from("client_food_prices").insert(row())).error?.message).toContain("price_limit");
  });
});
