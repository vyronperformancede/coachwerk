import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Ernährungs-Werkzeuge: Vorrat und Heißhunger-Protokoll. Kunde pflegt, Coach liest, sonst niemand. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["nt-owner", "nt-coach", "nt-client", "nt-client2", "nt-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Werkzeuge A", p_slug: slug("nt-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Werkzeuge B", p_slug: slug("nt-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Ernährungs-Werkzeuge", () => {
  it("Kunde trägt Vorrat und Heißhunger ein", async () => {
    expect((await client.client.from("pantry_items").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, name: "Haferflocken", quantity: 500, unit: "g", best_before: "2027-03-01" })).error).toBeNull();
    expect((await client.client.from("craving_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, kind: "sweet", intensity: 8, after_intensity: 3, outcome: "passed" })).error).toBeNull();
  });

  it("ungültige Werte werden abgelehnt", async () => {
    expect((await client.client.from("craving_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, kind: "spicy", intensity: 5 })).error).not.toBeNull();
    expect((await client.client.from("craving_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, kind: "sweet", intensity: 11 })).error).not.toBeNull();
    expect((await client.client.from("pantry_items").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, name: "" })).error).not.toBeNull();
  });

  it("Coach liest, ändert aber nicht", async () => {
    expect((await coach.client.from("pantry_items").select("name").eq("client_id", clientRow)).data).toEqual([{ name: "Haferflocken" }]);
    expect((await coach.client.from("craving_logs").select("kind").eq("client_id", clientRow)).data).toEqual([{ kind: "sweet" }]);
    await coach.client.from("pantry_items").delete().eq("client_id", clientRow);
    expect((await admin().from("pantry_items").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
  });

  it("andere Kunden und fremde Organisationen sehen und schreiben nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      for (const tbl of ["pantry_items", "craving_logs"] as const) {
        expect((await u.client.from(tbl).select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
      }
    }
    expect((await otherClient.client.from("pantry_items").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, name: "Reis" })).error).not.toBeNull();
    expect((await otherClient.client.from("pantry_items").insert({ id: randomUUID(), organization_id: org, client_id: otherRow, name: "Reis" })).error).toBeNull();
  });
});
