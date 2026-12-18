// Beispieldaten für Produkt-Duell, Koffein-Uhr und Protein-Verteilung der Selbst-Trackerin
// (Hilfe-Screenshots und Funktionsvideos); nur lokal, fiktiv.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

/** Zwei fiktive Supermarkt-Produkte mit Test-Barcodes (Präfix 200 = nur für interne Zwecke). */
export const DUEL_CODES = { a: "2000000000015", b: "2000000000022" };
const PRODUCTS = {
  de: [["Skyr Natur", "Hofmolkerei", 150, 63, 11, 4, 0.2], ["Protein-Riegel Schoko", "Fitbar", 60, 380, 30, 35, 12]],
  en: [["Plain skyr", "Farm dairy", 150, 63, 11, 4, 0.2], ["Chocolate protein bar", "Fitbar", 60, 380, 30, 35, 12]],
  tr: [["Sade skyr", "Çiftlik süthanesi", 150, 63, 11, 4, 0.2], ["Çikolatalı protein bar", "Fitbar", 60, 380, 30, 35, 12]],
};
// Stunden vor jetzt, Art, mg
const CAFFEINE = [[9.5, "coffee", 95], [6.75, "espresso", 63], [3.25, "energy", 80], [-15, "coffee", 95]];

export async function seedNutriExtra(admin, { org, clientId, locale = "de" }) {
  const lang = PRODUCTS[locale] ? locale : "de";
  const codes = Object.values(DUEL_CODES);
  const old = must(await admin.from("foods").select("id").eq("owner_client_id", clientId).in("barcode", codes), "old duel foods");
  if (old.length) {
    must(await admin.from("nutrition_logs").delete().in("food_id", old.map((f) => f.id)), "old duel logs");
    must(await admin.from("foods").delete().in("id", old.map((f) => f.id)), "old duel foods delete");
  }
  must(await admin.from("foods").insert(PRODUCTS[lang].map(([name, brand, serving, kcal, p, c, f], i) => ({
    id: randomUUID(), organization_id: org, owner_client_id: clientId, name, brand, unit: "g", serving_size: serving, barcode: codes[i],
    kcal, protein_g: p, carbs_g: c, fat_g: f, source: "custom",
  }))), "duel foods");
  must(await admin.from("caffeine_logs").delete().eq("client_id", clientId), "caffeine clear");
  const now = Date.now();
  must(await admin.from("caffeine_logs").insert(CAFFEINE.map(([h, kind, mg]) => ({
    id: randomUUID(), organization_id: org, client_id: clientId, kind, mg, taken_at: new Date(now - h * 3_600_000).toISOString(),
  })).filter((r) => new Date(r.taken_at).getTime() <= now)), "caffeine");
}
