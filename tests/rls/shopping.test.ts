import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

let owner: TestUser, client: TestUser, other: TestUser, otherClient: TestUser;
let org: string, otherOrg: string, clientRow: string, otherClientRow: string;

const state = () => ({ period_start: "2026-12-14", period_days: 7, people: 2, checked: [randomUUID()], extras: [{ id: randomUUID(), name: "Spülmittel" }] });

beforeAll(async () => {
  [owner, client, other, otherClient] = await Promise.all(["s-owner", "s-client", "s-other", "s-other-client"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Einkauf", p_slug: slug("einkauf") })).data as string;
  otherOrg = (await other.client.rpc("create_organization", { p_name: "Einkauf 2", p_slug: slug("einkauf2") })).data as string;
  clientRow = randomUUID();
  otherClientRow = randomUUID();
  await admin().from("clients").insert([
    { id: clientRow, organization_id: org, first_name: "Kauf", user_id: client.id, status: "active" },
    { id: otherClientRow, organization_id: otherOrg, first_name: "Fremd", user_id: otherClient.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: client.id, role: "client" },
    { organization_id: otherOrg, user_id: otherClient.id, role: "client" },
  ]);
});

describe("Einkaufsliste (client_shopping_lists)", () => {
  it("Kunde speichert seinen Zustand, Coach liest mit, fremde Organisation sieht nichts", async () => {
    const s = state();
    const ins = await client.client.from("client_shopping_lists").insert({ client_id: clientRow, organization_id: org, created_by: client.id, ...s });
    expect(ins.error).toBeNull();
    expect((await client.client.from("client_shopping_lists").update({ people: 3, checked: [] }).eq("client_id", clientRow)).error).toBeNull();
    const coach = await owner.client.from("client_shopping_lists").select("people, extras").eq("client_id", clientRow).single();
    expect(coach.data).toMatchObject({ people: 3, extras: s.extras });
    expect((await other.client.from("client_shopping_lists").select("client_id").eq("client_id", clientRow)).data).toEqual([]);
    expect((await otherClient.client.from("client_shopping_lists").select("client_id").eq("client_id", clientRow)).data).toEqual([]);
    // Coach darf nicht ändern oder löschen, fremde Kunden auch nicht
    await owner.client.from("client_shopping_lists").update({ people: 6 }).eq("client_id", clientRow);
    await otherClient.client.from("client_shopping_lists").update({ people: 6 }).eq("client_id", clientRow);
    await owner.client.from("client_shopping_lists").delete().eq("client_id", clientRow);
    expect((await admin().from("client_shopping_lists").select("people").eq("client_id", clientRow).single()).data!.people).toBe(3);
  });

  it("verhindert das Umhängen auf einen anderen Kunden oder eine andere Organisation", async () => {
    await client.client.from("client_shopping_lists").update({ organization_id: otherOrg }).eq("client_id", clientRow);
    await client.client.from("client_shopping_lists").update({ client_id: otherClientRow }).eq("client_id", clientRow);
    const row = (await admin().from("client_shopping_lists").select("client_id, organization_id").eq("client_id", clientRow).single()).data!;
    expect(row).toEqual({ client_id: clientRow, organization_id: org });
    // Für fremde Kunden kann niemand eine Liste anlegen
    const foreign = await client.client.from("client_shopping_lists").insert({ client_id: otherClientRow, organization_id: otherOrg, created_by: client.id, ...state() });
    expect(foreign.error).not.toBeNull();
    const wrongOrg = await otherClient.client.from("client_shopping_lists").insert({ client_id: otherClientRow, organization_id: org, created_by: otherClient.id, ...state() });
    expect(wrongOrg.error).not.toBeNull();
  });

  it("weist ungültige Inhalte ab", async () => {
    for (const bad of [
      { people: 7 },
      { period_days: 0 },
      { checked: ["<script>"] },
      { checked: Array.from({ length: 401 }, (_, i) => `k${i}`) },
      { extras: [{ id: "kein-uuid", name: "X" }] },
      { extras: [{ id: randomUUID(), name: "" }] },
      { extras: [{ id: randomUUID(), name: "X", html: "<b>" }] },
      { extras: Array.from({ length: 51 }, () => ({ id: randomUUID(), name: "X" })) },
    ]) {
      const r = await client.client.from("client_shopping_lists").update(bad).eq("client_id", clientRow);
      expect(r.error, JSON.stringify(bad).slice(0, 60)).not.toBeNull();
    }
    expect((await client.client.from("client_shopping_lists").delete().eq("client_id", clientRow)).error).toBeNull();
    expect((await admin().from("client_shopping_lists").select("client_id").eq("client_id", clientRow)).data).toHaveLength(0);
  });
});
