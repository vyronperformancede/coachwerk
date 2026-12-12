import { beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, type TestUser } from "./helpers";

/** Open-Food-Facts-Auszug: für angemeldete Nutzer lesbar und durchsuchbar, für niemanden beschreibbar, nicht öffentlich. */
let user: TestUser;
const codes = ["40000000901", "40000000902", "40000000903"];

beforeAll(async () => {
  user = await createUser("brand-user");
  const { error } = await admin().from("brand_foods").upsert([
    { barcode: codes[0], name: "Testflocken kernig", brand: "Prüfmühle", kcal: 361, protein_g: 13, carbs_g: 58, fat_g: 7, sold_de: true, sold_tr: false, scans: 50 },
    { barcode: codes[1], name: "Testflocken zart", brand: "Prüfmühle", kcal: 372, protein_g: 13, carbs_g: 59, fat_g: 7, sold_de: true, sold_tr: false, scans: 5 },
    { barcode: codes[2], name: "Test Bisküvi", brand: "Örnek", kcal: 450, protein_g: 6, carbs_g: 70, fat_g: 16, sold_de: false, sold_tr: true, scans: 0 },
  ]);
  if (error) throw error;
});

describe("Markenprodukte (Open-Food-Facts-Auszug)", () => {
  it("findet Produkte über mehrere Wörter aus Name und Marke, beliebte zuerst", async () => {
    const r = await user.client.rpc("search_brand_foods", { p_q: "prüfmühle testflocken", p_lang: "de", p_limit: 5 });
    expect(r.error).toBeNull();
    expect(r.data?.map((x: { barcode: string }) => x.barcode)).toEqual([codes[0], codes[1]]);
    const tr = await user.client.rpc("search_brand_foods", { p_q: "biskuvi ornek", p_lang: "tr", p_limit: 5 });
    expect(tr.data?.[0]?.barcode).toBe(codes[2]);
    // Türkisch nur am Wortanfang, Deutsch auch mitten im Wort
    expect((await user.client.rpc("search_brand_foods", { p_q: "flocken", p_lang: "tr", p_limit: 5 })).data).toEqual([]);
    expect((await user.client.rpc("search_brand_foods", { p_q: "flocken", p_lang: "de", p_limit: 5 })).data?.length).toBe(2);
  });

  it("ist nicht beschreibbar", async () => {
    const ins = await user.client.from("brand_foods").insert({ barcode: "40000000999", name: "x", kcal: 1 });
    expect(ins.error).not.toBeNull();
    await user.client.from("brand_foods").update({ kcal: 1 }).eq("barcode", codes[0]);
    await user.client.from("brand_foods").delete().eq("barcode", codes[0]);
    const after = await admin().from("brand_foods").select("kcal").eq("barcode", codes[0]).single();
    expect(Number(after.data!.kcal)).toBe(361);
  });

  it("ist für nicht angemeldete Besucher nicht lesbar", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.from("brand_foods").select("barcode").limit(1)).data ?? []).toEqual([]);
    expect((await anon.rpc("search_brand_foods", { p_q: "Testflocken" })).error).not.toBeNull();
  });
});
