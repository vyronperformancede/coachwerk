import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Community: andere Kunden blockieren (synthetische Testdaten). */
let owner: TestUser, coach: TestUser, anna: TestUser, ben: TestUser, cem: TestUser, other: TestUser;
let org: string;

beforeAll(async () => {
  [owner, coach, anna, ben, cem, other] = await Promise.all(["cb-owner", "cb-coach", "cb-anna", "cb-ben", "cb-cem", "cb-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Block A", p_slug: slug("cb-a") })).data as string;
  for (const [u, name] of [[anna, "Anna"], [ben, "Ben"], [cem, "Cem"]] as const) {
    await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: name, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
  }
  await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" });
  await admin().from("community_profiles").insert([
    { organization_id: org, user_id: anna.id, display_name: "Anna" },
    { organization_id: org, user_id: ben.id, display_name: "Ben" },
  ]);
});

describe("Community-Blockierungen", () => {
  it("Kunde blockiert ein anderes Community-Mitglied und sieht nur eigene Blockierungen", async () => {
    expect((await anna.client.from("community_blocks").insert({ organization_id: org, user_id: anna.id, blocked_id: ben.id, blocked_name: "Ben" })).error).toBeNull();
    expect((await anna.client.from("community_blocks").select("blocked_id")).data).toEqual([{ blocked_id: ben.id }]);
    expect((await ben.client.from("community_blocks").select("blocked_id")).data).toEqual([]);
    expect((await coach.client.from("community_blocks").select("blocked_id")).data).toEqual([]);
  });

  it("Team, man selbst, Personen ohne Community-Profil und fremde Einträge sind gesperrt", async () => {
    expect((await anna.client.from("community_blocks").insert({ organization_id: org, user_id: anna.id, blocked_id: coach.id, blocked_name: "Coach" })).error).not.toBeNull();
    expect((await anna.client.from("community_blocks").insert({ organization_id: org, user_id: anna.id, blocked_id: anna.id, blocked_name: "Anna" })).error).not.toBeNull();
    expect((await anna.client.from("community_blocks").insert({ organization_id: org, user_id: anna.id, blocked_id: cem.id, blocked_name: "Cem" })).error).not.toBeNull();
    expect((await anna.client.from("community_blocks").insert({ organization_id: org, user_id: ben.id, blocked_id: anna.id, blocked_name: "Anna" })).error).not.toBeNull();
    expect((await other.client.from("community_blocks").insert({ organization_id: org, user_id: other.id, blocked_id: ben.id, blocked_name: "Ben" })).error).not.toBeNull();
  });

  it("Blockierung lässt sich nur selbst aufheben", async () => {
    await ben.client.from("community_blocks").delete().eq("user_id", anna.id);
    expect((await admin().from("community_blocks").select("blocked_id").eq("user_id", anna.id)).data).toHaveLength(1);
    await anna.client.from("community_blocks").delete().eq("blocked_id", ben.id);
    expect((await admin().from("community_blocks").select("blocked_id").eq("user_id", anna.id)).data).toHaveLength(0);
  });
});
