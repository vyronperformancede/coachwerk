import "server-only";
import { mapOffProduct, type OffFood } from "@/lib/nutrition/open-food-facts";

/**
 * Anbindung an Open Food Facts (https://world.openfoodfacts.org).
 * Datenbanklizenz: ODbL 1.0, Inhalte: Database Contents License – Quellenangabe ist Pflicht.
 * Es werden nur Produktname, Marke, Barcode und Nährwerte pro 100 g/ml übernommen.
 * Keine personenbezogenen Daten werden übertragen (nur Barcode bzw. Suchbegriff).
 */
const enabled = () => process.env.OPEN_FOOD_FACTS_ENABLED !== "false";
const base = () => process.env.OPEN_FOOD_FACTS_BASE_URL || "https://world.openfoodfacts.org";
const UA = "VYRONCoachingSuite/0.1 (+https://coachwerk.vyronshop.de)";
const FIELDS = "code,product_name,product_name_de,generic_name,brands,quantity,serving_size,serving_quantity,nutriments,nutrition_data_per";

export type OffResult<T> = { ok: true; data: T } | { ok: false; error: "disabled" | "unreachable" | "not_found" };

async function get(path: string): Promise<Response | null> {
  try {
    return await fetch(`${base()}${path}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } });
  } catch {
    return null;
  }
}

export async function offProductByBarcode(barcode: string): Promise<OffResult<OffFood>> {
  if (!enabled()) return { ok: false, error: "disabled" };
  if (!/^[0-9]{6,14}$/.test(barcode)) return { ok: false, error: "not_found" };
  const res = await get(`/api/v2/product/${barcode}.json?fields=${FIELDS}`);
  if (!res) return { ok: false, error: "unreachable" };
  if (res.status === 404) return { ok: false, error: "not_found" };
  if (!res.ok) return { ok: false, error: "unreachable" };
  const json = (await res.json()) as { status?: number; product?: unknown };
  const mapped = json.status === 1 ? mapOffProduct(json.product, barcode) : null;
  return mapped ? { ok: true, data: mapped } : { ok: false, error: "not_found" };
}

export async function offSearch(query: string): Promise<OffResult<OffFood[]>> {
  if (!enabled()) return { ok: false, error: "disabled" };
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return { ok: true, data: [] };
  const res = await get(`/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`);
  if (!res || !res.ok) return { ok: false, error: "unreachable" };
  const json = (await res.json()) as { products?: unknown[] };
  return { ok: true, data: (json.products ?? []).map((p) => mapOffProduct(p)).filter((x): x is OffFood => x !== null) };
}
