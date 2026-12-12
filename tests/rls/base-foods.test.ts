import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Grunddatenbank (BLS 4.0): für angemeldete Nutzer lesbar, für niemanden beschreibbar, nicht öffentlich. */
let owner: TestUser, client: TestUser, org: string, clientRow: string;

beforeAll(async () => {
  [owner, client] = await Promise.all(["bf-owner", "bf-client"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Grunddaten", p_slug: slug("bf") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Bf", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
});

describe("Grunddatenbank", () => {
  it("Suche findet Haferflocken als ersten Treffer, in allen Sprachen und mit Tippfehler", async () => {
    const de = await client.client.rpc("search_base_foods", { p_q: "Haferflocken", p_lang: "de", p_limit: 5 });
    expect(de.error).toBeNull();
    expect(de.data?.[0]?.name).toBe("Haferflocken");
    const tr = await client.client.rpc("search_base_foods", { p_q: "yulaf", p_lang: "tr", p_limit: 5 });
    expect(tr.data?.[0]?.name).toBe("Yulaf ezmesi");
    const typo = await client.client.rpc("search_base_foods", { p_q: "Brokoli", p_lang: "en", p_limit: 5 });
    expect(typo.data?.[0]?.name).toBe("Broccoli");
  });

  it("Türkisch/Englisch: nur Wortanfänge (muz findet nicht Domuz …), Deutsch auch in zusammengesetzten Wörtern", async () => {
    const names = async (q: string, lang: string) =>
      ((await client.client.rpc("search_base_foods", { p_q: q, p_lang: lang, p_limit: 20 })).data ?? []).map((x: { name: string }) => x.name);
    const muz = await names("muz", "tr");
    expect(muz[0]).toBe("Muz");
    expect(muz.some((n: string) => /domuz/i.test(n))).toBe(false);
    expect((await names("elma", "tr")).every((n: string) => /^elma/i.test(n))).toBe(true);
    expect(await names("yulaf", "tr")).toContain("Suyla pişmiş yulaf lapası");
    expect(await names("flocken", "de")).toContain("Haferflocken");
  });

  it("ist nicht beschreibbar, auch nicht für Inhaber", async () => {
    const ins = await owner.client.from("base_foods").insert({ source_code: "ZZTEST1", source_name_de: "x", name_de: "x" });
    expect(ins.error).not.toBeNull();
    const { data: row } = await owner.client.from("base_foods").select("id, kcal").eq("source_code", "C133000").single();
    await owner.client.from("base_foods").update({ kcal: 1 }).eq("id", row!.id);
    await owner.client.from("base_foods").delete().eq("id", row!.id);
    const after = await admin().from("base_foods").select("kcal").eq("id", row!.id).single();
    expect(Number(after.data!.kcal)).toBe(Number(row!.kcal));
  });

  it("ist für nicht angemeldete Besucher nicht lesbar", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.from("base_foods").select("id").limit(1)).data ?? []).toEqual([]);
    expect((await anon.rpc("search_base_foods", { p_q: "Hafer" })).error).not.toBeNull();
  });

  it("Kunde darf eine Übernahme als eigenes Lebensmittel mit Quelle bls speichern", async () => {
    const ins = await client.client.from("foods").insert({ organization_id: org, owner_client_id: clientRow, name: "Haferflocken", kcal: 348, source: "bls", source_ref: "C133000" });
    expect(ins.error).toBeNull();
  });
});
