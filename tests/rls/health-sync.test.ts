import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Apple Health (iPhone-App): nur die eigene Kundenakte, Werte je Tag ohne Dubletten, Workouts per UUID einmalig. */
let client: TestUser, coach: TestUser, stranger: TestUser;
let org: string, clientRow: string;
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  [client, coach, stranger] = await Promise.all(["hs-client", "hs-coach", "hs-stranger"].map(createUser));
  org = (await coach.client.rpc("create_organization", { p_name: "HS", p_slug: slug("hs") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Health", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
});

describe("health_import", () => {
  it("übernimmt Schritte, Gewicht und Workouts in die eigene Akte", async () => {
    const { data, error } = await client.client.rpc("health_import", {
      p_client: clientRow,
      p_measurements: [{ metric: "steps", day: today, value: 8123 }, { metric: "weight", day: today, value: 81.25 }, { metric: "weight", day: "1999-01-01", value: 80 }],
      p_workouts: [{ id: "HK-1", type: "running", day: today, minutes: 30, km: 5.01 }, { id: "HK-2", type: "yoga", label: "Yoga", day: today, minutes: 20 }],
    });
    expect(error).toBeNull();
    expect(data).toEqual({ measurements: 2, workouts: 2 });
    const acts = (await admin().from("activities").select("activity_type, custom_type, source, external_id").eq("client_id", clientRow).order("external_id")).data;
    expect(acts).toEqual([
      { activity_type: "running", custom_type: null, source: "health", external_id: "HK-1" },
      { activity_type: "other", custom_type: "Yoga", source: "health", external_id: "HK-2" },
    ]);
  });
  it("aktualisiert den Tageswert statt zu verdoppeln, Workouts nur einmal", async () => {
    const { data } = await client.client.rpc("health_import", {
      p_client: clientRow, p_measurements: [{ metric: "steps", day: today, value: 9000 }], p_workouts: [{ id: "HK-1", type: "running", day: today, minutes: 30 }],
    });
    expect(data).toEqual({ measurements: 1, workouts: 0 });
    const steps = (await admin().from("body_measurements").select("value").eq("client_id", clientRow).eq("metric_key", "steps")).data;
    expect(steps?.map((s) => Number(s.value))).toEqual([9000]);
  });
  it("Coach und Fremde dürfen nicht für den Kunden importieren", async () => {
    expect((await coach.client.rpc("health_import", { p_client: clientRow, p_measurements: [{ metric: "steps", day: today, value: 1 }] })).error).not.toBeNull();
    expect((await stranger.client.rpc("health_import", { p_client: clientRow, p_measurements: [{ metric: "steps", day: today, value: 1 }] })).error).not.toBeNull();
  });
  it("Kunde löscht seine Health-Werte, aber nicht fremde", async () => {
    await stranger.client.from("body_measurements").delete().eq("client_id", clientRow).eq("source", "health");
    expect((await admin().from("body_measurements").select("id").eq("client_id", clientRow).eq("source", "health")).data).toHaveLength(2);
    await client.client.from("body_measurements").delete().eq("client_id", clientRow).eq("source", "health");
    expect((await admin().from("body_measurements").select("id").eq("client_id", clientRow).eq("source", "health")).data).toHaveLength(0);
  });
});
