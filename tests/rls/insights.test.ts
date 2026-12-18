import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Einblicke: Zeitkapsel nur für den Kunden selbst, Kleidungs-Ziel für Kunde (schreiben) und Coach (lesen). */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string;
const day = (offset: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["in-owner", "in-coach", "in-client", "in-client2", "in-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Einblicke A", p_slug: slug("in-a") })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Einblicke B", p_slug: slug("in-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Zeitkapsel", () => {
  it("Kunde versiegelt, liest und kann erst ab dem Öffnungstag öffnen", async () => {
    const id = randomUUID();
    expect((await client.client.from("time_capsules").insert({ id, organization_id: org, client_id: clientRow, message: "Halte durch", open_on: day(28) })).error).toBeNull();
    expect((await client.client.from("time_capsules").select("message").eq("id", id)).data).toHaveLength(1);
    expect((await client.client.from("time_capsules").update({ opened_at: new Date().toISOString() }).eq("id", id)).error?.message).toContain("time_capsule_sealed");
    // Text nach dem Versiegeln nicht änderbar
    expect((await client.client.from("time_capsules").update({ message: "neu" }).eq("id", id)).error).not.toBeNull();
  });

  it("Öffnungstag zu früh (unter 7 Tagen) wird abgelehnt", async () => {
    expect((await client.client.from("time_capsules").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, message: "x", open_on: day(3) })).error).not.toBeNull();
  });

  it("fällige Kapsel lässt sich öffnen", async () => {
    const id = randomUUID();
    const created = new Date(Date.now() - 30 * 86_400_000).toISOString();
    expect((await admin().from("time_capsules").insert({ id, organization_id: org, client_id: clientRow, message: "Damals", open_on: day(-2), created_at: created })).error).toBeNull();
    const { error } = await client.client.from("time_capsules").update({ opened_at: new Date().toISOString() }).eq("id", id);
    expect(error).toBeNull();
  });

  it("Coach, Inhaber, andere Kunden und fremde Organisationen sehen keine Kapseln", async () => {
    for (const u of [coach, owner, otherClient, foreignOwner]) {
      expect((await u.client.from("time_capsules").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
      expect((await u.client.from("time_capsules").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, message: "x", open_on: day(30) })).error).not.toBeNull();
    }
  });
});

describe("Kleidungs-Ziel", () => {
  let goal: string;
  it("Kunde legt an und trägt Anprobe ein", async () => {
    goal = randomUUID();
    expect((await client.client.from("clothing_goals").insert({ id: goal, organization_id: org, client_id: clientRow, label: "Jeans 32", metric_key: "waist", start_value: 90, target_value: 82 })).error).toBeNull();
    expect((await client.client.from("clothing_goals").update({ fit_log: [{ date: day(0), fit: "tight" }] }).eq("id", goal)).error).toBeNull();
  });

  it("zugewiesener Coach sieht das Ziel, kann es aber nicht ändern", async () => {
    expect((await coach.client.from("clothing_goals").select("label").eq("id", goal)).data?.[0]?.label).toBe("Jeans 32");
    await coach.client.from("clothing_goals").update({ label: "geändert" }).eq("id", goal);
    expect((await admin().from("clothing_goals").select("label").eq("id", goal).single()).data?.label).toBe("Jeans 32");
  });

  it("andere Kunden und fremde Organisationen sehen nichts", async () => {
    for (const u of [otherClient, foreignOwner]) {
      expect((await u.client.from("clothing_goals").select("id").eq("id", goal)).data ?? []).toHaveLength(0);
    }
  });

  it("höchstens 5 offene Ziele", async () => {
    for (let i = 0; i < 4; i++) {
      expect((await client.client.from("clothing_goals").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, label: `K${i}`, metric_key: "hip", start_value: 100, target_value: 95 })).error).toBeNull();
    }
    expect((await client.client.from("clothing_goals").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, label: "zu viel", metric_key: "hip", start_value: 100, target_value: 95 })).error?.message).toContain("clothing_goal_limit");
  });
});
