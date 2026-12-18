import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Alltag: Bewegungs-Snacks nur für den Kunden selbst, Selbstversuche liest der Coach mit. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["ev-owner", "ev-coach", "ev-client", "ev-client2", "ev-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Alltag A", p_slug: slug("ev-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Alltag B", p_slug: slug("ev-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Alltag", () => {
  it("Kunde speichert Snack-Einstellungen und Selbstversuch", async () => {
    expect((await client.client.from("move_snack_settings").upsert({ client_id: clientRow, organization_id: org, from_hour: 8, to_hour: 16, every_min: 90 }, { onConflict: "client_id" })).error).toBeNull();
    expect((await client.client.from("self_experiments").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "Früher ins Bett", metric: "energy", start_date: "2026-12-01", days: 14 })).error).toBeNull();
  });

  it("ungültige Werte werden abgelehnt", async () => {
    expect((await client.client.from("move_snack_settings").update({ every_min: 30 }).eq("client_id", clientRow)).error).not.toBeNull();
    expect((await client.client.from("move_snack_settings").update({ from_hour: 16, to_hour: 10 }).eq("client_id", clientRow)).error).not.toBeNull();
    expect((await client.client.from("self_experiments").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "x", metric: "steps", start_date: "2026-12-01", days: 14 })).error).not.toBeNull();
    expect((await client.client.from("self_experiments").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "x", metric: "mood", start_date: "2026-12-01", days: 10 })).error).not.toBeNull();
  });

  it("Coach liest Selbstversuche, aber keine Snack-Einstellungen", async () => {
    expect((await coach.client.from("self_experiments").select("title").eq("client_id", clientRow)).data).toEqual([{ title: "Früher ins Bett" }]);
    expect((await coach.client.from("move_snack_settings").select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    await coach.client.from("self_experiments").delete().eq("client_id", clientRow);
    expect((await admin().from("self_experiments").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
  });

  it("andere Kunden und fremde Organisationen sehen und schreiben nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      for (const tbl of ["move_snack_settings", "self_experiments"] as const) {
        expect((await u.client.from(tbl).select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
      }
    }
    expect((await otherClient.client.from("self_experiments").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, title: "x", metric: "mood", start_date: "2026-12-01", days: 7 })).error).not.toBeNull();
    expect((await otherClient.client.from("move_snack_settings").insert({ client_id: otherRow, organization_id: org })).error).toBeNull();
  });
});
