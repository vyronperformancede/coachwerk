import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Geräte-Gedächtnis und eigene Belohnungen: Kunde pflegt, Coach liest, sonst niemand. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string, exId: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["gt-owner", "gt-coach", "gt-client", "gt-client2", "gt-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Gym A", p_slug: slug("gt-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Gym B", p_slug: slug("gt-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  exId = (await admin().from("exercises").select("id").is("organization_id", null).limit(1).single()).data!.id;
});

describe("Geräte-Gedächtnis und Belohnungen", () => {
  const rewardId = randomUUID();
  it("Kunde merkt Einstellungen und legt Belohnungen an", async () => {
    expect((await client.client.from("machine_settings").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, exercise_id: exId, gym: "", settings: "Sitz 4" })).error).toBeNull();
    expect((await client.client.from("machine_settings").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, exercise_id: exId, gym: "", settings: "doppelt" })).error).not.toBeNull();
    expect((await client.client.from("client_rewards").insert({ id: rewardId, organization_id: org, client_id: clientRow, title: "Schuhe", metric: "workouts", target: 20 })).error).toBeNull();
    expect((await client.client.from("client_rewards").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "x", metric: "steps", target: 1 })).error).not.toBeNull();
    expect((await client.client.from("client_rewards").update({ claimed_at: new Date().toISOString() }).eq("id", rewardId)).error).toBeNull();
  });

  it("geschützte Spalten bleiben unverändert", async () => {
    await client.client.from("client_rewards").update({ client_id: otherRow }).eq("id", rewardId);
    expect((await admin().from("client_rewards").select("client_id").eq("id", rewardId).single()).data?.client_id).toBe(clientRow);
  });

  it("Coach liest, ändert aber nicht", async () => {
    expect((await coach.client.from("machine_settings").select("settings").eq("client_id", clientRow)).data).toEqual([{ settings: "Sitz 4" }]);
    await coach.client.from("client_rewards").update({ title: "geändert" }).eq("id", rewardId);
    expect((await admin().from("client_rewards").select("title").eq("id", rewardId).single()).data?.title).toBe("Schuhe");
  });

  it("andere Kunden und fremde Organisationen sehen und schreiben nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      for (const tbl of ["machine_settings", "client_rewards"] as const) {
        expect((await u.client.from(tbl).select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
      }
    }
    expect((await otherClient.client.from("client_rewards").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "fremd", metric: "workouts", target: 5 })).error).not.toBeNull();
  });
});
