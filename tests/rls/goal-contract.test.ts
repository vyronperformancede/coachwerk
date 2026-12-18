import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

/** Zielvertrag (Coach legt an, Kunde bestätigt per RPC, danach fest) und Ergebnis-Siegel (nur Aggregat, nur eingeschaltet). */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, orgSlug: string, clientRow: string, contractId: string;
const ms = [{ label: "Erste 3 kg", metric_key: "weight", start: 82, target: 79, due: null }];

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["gc-owner", "gc-coach", "gc-client", "gc-client2", "gc-foreign"].map(createUser));
  orgSlug = slug("gc-a");
  org = (await owner.client.rpc("create_organization", { p_name: "Vertrag A", p_slug: orgSlug })).data as string;
  await foreignOwner.client.rpc("create_organization", { p_name: "Vertrag B", p_slug: slug("gc-b") });
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Zielvertrag", () => {
  it("Coach legt an und unterschreibt nur als er selbst", async () => {
    contractId = randomUUID();
    const row = { id: contractId, organization_id: org, client_id: clientRow, title: "Sommer", goal: "3 kg weniger", milestones: ms, start_date: "2026-12-18" };
    expect((await coach.client.from("goal_contracts").insert({ ...row, id: randomUUID(), coach_signed_by: owner.id })).error).not.toBeNull();
    expect((await coach.client.from("goal_contracts").insert({ ...row, coach_signed_by: coach.id })).error).toBeNull();
    // nur ein aktiver Vertrag je Kunde
    expect((await coach.client.from("goal_contracts").insert({ ...row, id: randomUUID(), coach_signed_by: coach.id })).error?.code).toBe("23505");
  });

  it("Kunde sieht, kann aber nicht direkt ändern oder unterschreiben", async () => {
    expect((await client.client.from("goal_contracts").select("title").eq("id", contractId)).data?.[0]?.title).toBe("Sommer");
    await client.client.from("goal_contracts").update({ goal: "anders" }).eq("id", contractId);
    expect((await coach.client.from("goal_contracts").update({ client_signature: "Fake", client_signed_at: new Date().toISOString() }).eq("id", contractId)).error?.message).toContain("goal_contract_signature");
    expect((await admin().from("goal_contracts").select("goal").eq("id", contractId).single()).data?.goal).toBe("3 kg weniger");
  });

  it("andere Kunden und fremde Organisationen sehen nichts und können nicht unterschreiben", async () => {
    for (const u of [otherClient, foreignOwner]) {
      expect((await u.client.from("goal_contracts").select("id").eq("id", contractId)).data ?? []).toHaveLength(0);
      expect((await u.client.rpc("sign_goal_contract", { p_id: contractId, p_name: "Max Muster" })).error).not.toBeNull();
    }
  });

  it("Kunde bestätigt per RPC, danach ist der Inhalt fest", async () => {
    expect((await client.client.rpc("sign_goal_contract", { p_id: contractId, p_name: "Lena Beispiel" })).error).toBeNull();
    expect((await client.client.rpc("sign_goal_contract", { p_id: contractId, p_name: "Lena Beispiel" })).error).not.toBeNull();
    expect((await coach.client.from("goal_contracts").update({ goal: "neu" }).eq("id", contractId)).error?.message).toContain("goal_contract_locked");
    expect((await coach.client.from("goal_contracts").update({ status: "completed" }).eq("id", contractId)).error).toBeNull();
  });
});

describe("Ergebnis-Siegel", () => {
  it("öffentlich nur, wenn veröffentlicht und eingeschaltet; Vorschau nur fürs Team", async () => {
    expect((await admin().from("coach_sites").upsert({ organization_id: org, published: true, imprint: "Max Muster, Musterstr. 1, 12345 Berlin", show_results_seal: false }, { onConflict: "organization_id" })).error).toBeNull();
    expect((await anon().rpc("public_results_seal", { p_slug: orgSlug })).data).toBeNull();
    await admin().from("coach_sites").update({ show_results_seal: true }).eq("organization_id", org);
    const pub = (await anon().rpc("public_results_seal", { p_slug: orgSlug })).data as { clients: number; avg_kg_12w: number | null };
    expect(pub.clients).toBe(0);
    expect(pub.avg_kg_12w).toBeNull(); // zu wenige Kunden
    expect((await owner.client.rpc("results_seal_preview", { p_org: org })).error).toBeNull();
    expect((await client.client.rpc("results_seal_preview", { p_org: org })).error).not.toBeNull();
    expect((await foreignOwner.client.rpc("results_seal_preview", { p_org: org })).error).not.toBeNull();
  });
});
