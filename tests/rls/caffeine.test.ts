import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Koffein-Uhr: Kunde pflegt, Coach liest, sonst niemand. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["cf-owner", "cf-coach", "cf-client", "cf-client2", "cf-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Koffein A", p_slug: slug("cf-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Koffein B", p_slug: slug("cf-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Koffein-Uhr", () => {
  const id = randomUUID();
  it("Kunde trägt Koffein ein, ungültige Werte scheitern", async () => {
    expect((await client.client.from("caffeine_logs").insert({ id, organization_id: org, client_id: clientRow, taken_at: new Date().toISOString(), mg: 95, kind: "coffee" })).error).toBeNull();
    expect((await client.client.from("caffeine_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, taken_at: new Date().toISOString(), mg: 5000 })).error).not.toBeNull();
    expect((await client.client.from("caffeine_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, taken_at: new Date().toISOString(), mg: 50, kind: "bier" })).error).not.toBeNull();
  });

  it("geschützte Spalten bleiben unverändert", async () => {
    await client.client.from("caffeine_logs").update({ client_id: otherRow }).eq("id", id);
    expect((await admin().from("caffeine_logs").select("client_id").eq("id", id).single()).data?.client_id).toBe(clientRow);
  });

  it("Coach liest, ändert und löscht aber nicht", async () => {
    expect((await coach.client.from("caffeine_logs").select("mg").eq("client_id", clientRow)).data).toEqual([{ mg: 95 }]);
    await coach.client.from("caffeine_logs").update({ mg: 1 }).eq("id", id);
    await coach.client.from("caffeine_logs").delete().eq("id", id);
    expect((await admin().from("caffeine_logs").select("mg").eq("id", id).single()).data?.mg).toBe(95);
  });

  it("andere Kunden und fremde Organisationen sehen und schreiben nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      expect((await u.client.from("caffeine_logs").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    }
    expect((await otherClient.client.from("caffeine_logs").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, taken_at: new Date().toISOString(), mg: 10 })).error).not.toBeNull();
  });
});
