import type { ItemRef } from "./plan";

/** Eingabeeinheit der Mengeneingabe: Grundeinheit (g/ml) oder Portionen. Rezepte immer in Portionen. */
export type QuantityMode = "base" | "serving";

/** Obergrenze je Eintrag (g/ml bzw. Portionen) – identisch zur Validierung im Plan-Editor. */
export const MAX_AMOUNT = 10000;

/** Vorschlag für die Mengeneingabe: Rezept 1 Portion, Lebensmittel Packungsportion bzw. 100 g/ml. */
export function defaultQuantity(ref: ItemRef): { mode: QuantityMode; value: number } {
  if (ref.kind === "recipe") return { mode: "serving", value: 1 };
  return { mode: "base", value: ref.serving_size && ref.serving_size > 0 ? ref.serving_size : 100 };
}

/** Deutsche oder englische Dezimalschreibweise einlesen; ungültig/≤ 0 → null. */
export function parseAmount(input: string): number | null {
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Eingabe in die gespeicherte Menge umrechnen (Lebensmittel: g/ml, Rezept: Portionen). null = ungültig. */
export function quantityToAmount(ref: ItemRef, value: number | null, mode: QuantityMode): number | null {
  if (value === null) return null;
  let amount = value;
  if (ref.kind === "food" && mode === "serving") {
    if (!ref.serving_size || ref.serving_size <= 0) return null;
    amount = value * ref.serving_size;
  }
  amount = Math.round(amount * 100) / 100;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}
