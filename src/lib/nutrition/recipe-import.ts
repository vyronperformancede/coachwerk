/**
 * Rezeptimport aus strukturierten Daten (schema.org/Recipe als JSON-LD), z. B. aus eigenen Rezepten oder Quellen,
 * deren Nutzung erlaubt ist. Es werden keine Webseiten abgerufen. Nährwertangaben der Quelle werden bewusst NICHT
 * übernommen – Nährwerte entstehen nur über zugeordnete Lebensmittel.
 */
export interface ImportedRecipe {
  name: string; description: string | null; instructions: string | null; servings: number; prep_minutes: number | null;
  tags: string[]; ingredients: string[];
}

const strip = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function findRecipe(node: unknown, depth = 0): Record<string, unknown> | null {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
    return null;
  }
  if (typeof node !== "object") return null;
  const o = node as Record<string, unknown>;
  const type = o["@type"];
  if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) return o;
  if (o["@graph"]) return findRecipe(o["@graph"], depth + 1);
  return null;
}

/** ISO-8601-Dauer (PT1H30M) → Minuten */
export function durationMinutes(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = v.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i);
  if (!m) return null;
  const min = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return min > 0 && min <= 1440 ? min : null;
}

function instructionsText(v: unknown): string[] {
  if (!v) return [];
  if (typeof v === "string") return [strip(v)].filter(Boolean);
  if (Array.isArray(v)) return v.flatMap(instructionsText);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.itemListElement) return instructionsText(o.itemListElement);
    if (typeof o.text === "string") return [strip(o.text)].filter(Boolean);
    if (typeof o.name === "string") return [strip(o.name)].filter(Boolean);
  }
  return [];
}

export function parseRecipeJsonLd(text: string): ImportedRecipe | { error: "recipeImport.errors.json" | "recipeImport.errors.noRecipe" } {
  let data: unknown;
  // Auch ein kompletter <script type="application/ld+json">-Block wird akzeptiert
  const body = text.trim().replace(/^<script[^>]*>/i, "").replace(/<\/script>\s*$/i, "");
  try { data = JSON.parse(body); } catch { return { error: "recipeImport.errors.json" }; }
  const r = findRecipe(data);
  if (!r) return { error: "recipeImport.errors.noRecipe" };
  const name = typeof r.name === "string" ? strip(r.name).slice(0, 160) : "";
  if (!name) return { error: "recipeImport.errors.noRecipe" };
  const yieldRaw = Array.isArray(r.recipeYield) ? r.recipeYield[0] : r.recipeYield;
  const servings = Math.min(100, Math.max(1, Number(String(yieldRaw ?? "1").match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(",", ".") ?? 1) || 1));
  const steps = instructionsText(r.recipeInstructions);
  const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [])
    .filter((x): x is string => typeof x === "string").map(strip).filter(Boolean).map((x) => x.slice(0, 200)).slice(0, 100);
  const keywords = typeof r.keywords === "string" ? r.keywords.split(",") : Array.isArray(r.keywords) ? r.keywords.filter((k): k is string => typeof k === "string") : [];
  return {
    name,
    description: typeof r.description === "string" ? strip(r.description).slice(0, 4000) || null : null,
    instructions: steps.length ? steps.map((s, i) => `${i + 1}. ${s}`).join("\n").slice(0, 10000) : null,
    servings,
    prep_minutes: durationMinutes(r.totalTime) ?? durationMinutes(r.prepTime),
    tags: keywords.map((k) => strip(k)).filter(Boolean).slice(0, 10),
    ingredients,
  };
}
