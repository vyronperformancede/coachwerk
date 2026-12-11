import "server-only";
import { mapOffProduct, rankByCountry, type OffFood, type OffLang } from "@/lib/nutrition/open-food-facts";

/**
 * Anbindung an Open Food Facts (https://world.openfoodfacts.org).
 * Datenbanklizenz: ODbL 1.0, Inhalte: Database Contents License – Quellenangabe ist Pflicht.
 * Es werden nur Produktname, Marke, Barcode und Nährwerte pro 100 g/ml übernommen.
 * Sprache: Die weltweite Datenbank ist für alle Sprachen dieselbe; je nach Oberflächensprache werden der
 * Produktname in dieser Sprache (product_name_de/_en/_tr) bevorzugt und Produkte aus dem Sprachraum
 * (Deutschland bzw. Türkei) zuerst angezeigt.
 * Keine personenbezogenen Daten werden übertragen (nur Barcode bzw. Suchbegriff).
 */
const enabled = () => process.env.OPEN_FOOD_FACTS_ENABLED !== "false";
const base = () => process.env.OPEN_FOOD_FACTS_BASE_URL || "https://world.openfoodfacts.org";
const UA = "VYRONCoachingSuite/0.1 (+https://coachwerk.vyronshop.de)";
const FIELDS = "code,product_name,product_name_de,product_name_en,product_name_tr,generic_name,countries_tags,brands,quantity,serving_size,serving_quantity,nutriments,nutrition_data_per";

export type OffResult<T> = { ok: true; data: T } | { ok: false; error: "disabled" | "unreachable" | "not_found" };

async function get(path: string): Promise<Response | null> {
  try {
    return await fetch(`${base()}${path}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } });
  } catch {
    return null;
  }
}

export async function offProductByBarcode(barcode: string, lang: OffLang = "de"): Promise<OffResult<OffFood>> {
  if (!enabled()) return { ok: false, error: "disabled" };
  if (!/^[0-9]{6,14}$/.test(barcode)) return { ok: false, error: "not_found" };
  const res = await get(`/api/v2/product/${barcode}.json?fields=${FIELDS}`);
  if (!res) return { ok: false, error: "unreachable" };
  if (res.status === 404) return { ok: false, error: "not_found" };
  if (!res.ok) return { ok: false, error: "unreachable" };
  const json = (await res.json()) as { status?: number; product?: unknown };
  const mapped = json.status === 1 ? mapOffProduct(json.product, barcode, lang) : null;
  return mapped ? { ok: true, data: mapped } : { ok: false, error: "not_found" };
}

export async function offSearch(query: string, lang: OffLang = "de"): Promise<OffResult<OffFood[]>> {
  if (!enabled()) return { ok: false, error: "disabled" };
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return { ok: true, data: [] };
  const res = await get(`/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&lc=${lang}&fields=${FIELDS}`);
  if (!res || !res.ok) return { ok: false, error: "unreachable" };
  const json = (await res.json()) as { products?: unknown[] };
  const mapped = (json.products ?? []).flatMap((raw) => {
    const item = mapOffProduct(raw, undefined, lang);
    return item ? [{ raw, item }] : [];
  });
  return { ok: true, data: rankByCountry(mapped, lang) };
}
