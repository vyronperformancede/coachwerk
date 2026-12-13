import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Tägliche Ein-Tipp-Abfrage: nur eigene Werte für heute/gestern; sichtbar für Kunde und zuständigen Coach. */
let owner: TestUser, coach: TestUser, staff: TestUser, client: TestUser, other: TestUser, foreign: TestUser;
let org: string, clientId: string, otherId: string;

beforeAll(async () => {
  [owner, coach, staff, client, other, foreign] = await Promise.all(["dc-owner", "dc-coach", "dc-staff", "dc-client", "dc-other", "dc-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Tagesform A", p_slug: slug("dc") })).data as string;
  await foreign.client.rpc("create_organization", { p_name: "Tagesform B", p_slug: slug("dc2") });
  clientId = randomUUID(); otherId = randomUUID();
  expect((await admin().from("clients").insert([
    { id: clientId, organization_id: org, first_name: "Tia", last_name: "Test", user_id: client.id, status: "active" },
    { id: otherId, organization_id: org, first_name: "Udo", last_name: "Test", user_id: other.id, status: "active" },
  ])).error).toBeNull();
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: client.id, role: "client" }, { organization_id: org, user_id: other.id, role: "client" },
    { organization_id: org, user_id: staff.id, role: "staff" },
  ]);
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientId, member_id: cm.data!.id });
});

describe("Tägliche Ein-Tipp-Abfrage", () => {
  it("Kunde setzt Werte einzeln, ändert und entfernt sie", async () => {
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: 4 })).error).toBeNull();
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "sleep", p_value: 2 })).error).toBeNull();
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: 5 })).error).toBeNull();
    const { data } = await client.client.from("daily_checks").select("mood, energy, sleep").eq("client_id", clientId);
    expect(data).toEqual([{ mood: 5, energy: null, sleep: 2 }]);
    await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: null as unknown as number });
    await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "sleep", p_value: null as unknown as number });
    expect((await client.client.from("daily_checks").select("mood").eq("client_id", clientId)).data).toEqual([]);
    await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "energy", p_value: 3 });
  });

  it("ungültige Werte, Tage und fremde Kunden werden abgelehnt; kein direktes Schreiben", async () => {
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: 6 })).error?.message).toContain("invalid_value");
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "weight", p_value: 3 })).error?.message).toContain("invalid_kind");
    expect((await client.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: 3, p_day: "2020-01-01" })).error?.message).toContain("invalid_day");
    for (const u of [other, coach, owner, foreign]) {
      expect((await u.client.rpc("set_daily_check", { p_client: clientId, p_kind: "mood", p_value: 1 })).error?.message).toContain("forbidden");
    }
    expect((await client.client.from("daily_checks").insert({ organization_id: org, client_id: clientId, log_date: "2026-01-01", mood: 1 })).error).not.toBeNull();
    expect((await client.client.from("daily_checks").update({ mood: 1 }).eq("client_id", clientId).select("mood")).data ?? []).toEqual([]);
  });

  it("sichtbar für Kunde, zuständigen Coach und Inhaber; nicht für andere", async () => {
    for (const u of [client, coach, owner]) expect((await u.client.from("daily_checks").select("energy").eq("client_id", clientId)).data).toEqual([{ energy: 3 }]);
    for (const u of [other, staff, foreign]) expect((await u.client.from("daily_checks").select("energy").eq("client_id", clientId)).data).toEqual([]);
  });
});
