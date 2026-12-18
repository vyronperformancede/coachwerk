import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Trainings-Kompass: Muskelkater, Kraftziele, Beschwerden. Kunde pflegt, Coach liest, sonst niemand. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string, exId: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["tc-owner", "tc-coach", "tc-client", "tc-client2", "tc-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Kompass A", p_slug: slug("tc-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Kompass B", p_slug: slug("tc-b") });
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

describe("Trainings-Kompass", () => {
  it("Kunde speichert Muskelkater, Kraftziel und Beschwerden", async () => {
    expect((await client.client.from("soreness_logs").upsert({ organization_id: org, client_id: clientRow, log_date: "2026-12-18", levels: { chest: 2 } }, { onConflict: "client_id,log_date" })).error).toBeNull();
    expect((await client.client.from("soreness_logs").upsert({ organization_id: org, client_id: clientRow, log_date: "2026-12-18", levels: { chest: 3 } }, { onConflict: "client_id,log_date" })).error).toBeNull();
    expect((await client.client.from("strength_targets").upsert({ organization_id: org, client_id: clientRow, exercise_id: exId, target_kg: 120 }, { onConflict: "client_id,exercise_id" })).error).toBeNull();
    expect((await client.client.from("body_limits").upsert({ organization_id: org, client_id: clientRow, areas: ["knee"], note: "links" }, { onConflict: "client_id" })).error).toBeNull();
  });

  it("ungültige Bereiche werden abgelehnt", async () => {
    expect((await client.client.from("body_limits").update({ areas: ["toe"] }).eq("client_id", clientRow)).error).not.toBeNull();
  });

  it("Coach liest, ändert aber nicht", async () => {
    expect((await coach.client.from("soreness_logs").select("levels").eq("client_id", clientRow)).data).toEqual([{ levels: { chest: 3 } }]);
    expect((await coach.client.from("body_limits").select("areas").eq("client_id", clientRow)).data).toEqual([{ areas: ["knee"] }]);
    await coach.client.from("body_limits").update({ areas: [] }).eq("client_id", clientRow);
    expect((await admin().from("body_limits").select("areas").eq("client_id", clientRow).single()).data?.areas).toEqual(["knee"]);
  });

  it("andere Kunden und fremde Organisationen sehen und schreiben nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      for (const tbl of ["soreness_logs", "strength_targets", "body_limits"] as const) {
        expect((await u.client.from(tbl).select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
      }
    }
    expect((await otherClient.client.from("soreness_logs").insert({ organization_id: org, client_id: clientRow, log_date: "2026-12-17", levels: {} })).error).not.toBeNull();
    expect((await otherClient.client.from("soreness_logs").insert({ organization_id: org, client_id: otherRow, log_date: "2026-12-17", levels: {} })).error).toBeNull();
  });
});
