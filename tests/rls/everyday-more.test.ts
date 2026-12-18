import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Haltungs-Check (Coach liest mit) und Schwangerschafts-Modus (nur die Person selbst, nur mit Schalter). */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser;
let org: string, clientRow: string;
let flagBefore: boolean | null = null;

const posture = () => ({ id: randomUUID(), organization_id: org, client_id: clientRow, view: "front", shoulder_tilt: 2.5, hip_tilt: -1, head_shift: 3, score: 91 });
const setFlag = (enabled: boolean) => admin().from("feature_flags").update({ enabled }).eq("key", "module.pregnancy");

beforeAll(async () => {
  [owner, coach, client, otherClient] = await Promise.all(["evm-owner", "evm-coach", "evm-client", "evm-client2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Alltag M", p_slug: slug("evm-a") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "c1", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
  await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: "c2", user_id: otherClient.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: otherClient.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
  flagBefore = (await admin().from("feature_flags").select("enabled").eq("key", "module.pregnancy").single()).data?.enabled ?? null;
});
afterAll(async () => { if (flagBefore !== null) await setFlag(flagBefore); });

describe("Haltungs-Check", () => {
  it("Kunde speichert Messwerte, Coach liest mit, schreibt aber nicht", async () => {
    expect((await client.client.from("posture_checks").insert(posture())).error).toBeNull();
    expect((await coach.client.from("posture_checks").select("score").eq("client_id", clientRow)).data).toEqual([{ score: 91 }]);
    expect((await coach.client.from("posture_checks").insert(posture())).error).not.toBeNull();
  });
  it("ungültige Werte und fremde Kunden werden abgelehnt", async () => {
    expect((await client.client.from("posture_checks").insert({ ...posture(), score: 120 })).error).not.toBeNull();
    expect((await client.client.from("posture_checks").insert({ ...posture(), view: "back" })).error).not.toBeNull();
    expect((await otherClient.client.from("posture_checks").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    expect((await otherClient.client.from("posture_checks").insert(posture())).error).not.toBeNull();
  });
});

describe("Schwangerschafts-Modus", () => {
  it("ohne Schalter kein Zugriff", async () => {
    await setFlag(false);
    expect((await client.client.from("pregnancy_profiles").insert({ client_id: clientRow, organization_id: org, due_date: "2027-06-01" })).error).not.toBeNull();
  });
  it("mit Schalter nur die Person selbst, auch der Coach nicht", async () => {
    await setFlag(true);
    expect((await client.client.from("pregnancy_profiles").insert({ client_id: clientRow, organization_id: org, due_date: "2027-06-01" })).error).toBeNull();
    expect((await client.client.from("pregnancy_profiles").select("due_date").eq("client_id", clientRow)).data).toEqual([{ due_date: "2027-06-01" }]);
    for (const u of [coach, owner, otherClient]) {
      expect((await u.client.from("pregnancy_profiles").select("client_id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    }
    await setFlag(false);
    expect((await client.client.from("pregnancy_profiles").select("due_date").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
  });
});
