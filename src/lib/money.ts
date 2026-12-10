/** Betragseingabe („149,90“, „1.234,50“, „149.9“) → Cent. Leer → null, ungültig → "invalid". */
export function parseMoney(raw: unknown): number | null | "invalid" {
  const s = String(raw ?? "").trim().replace(/\s/g, "");
  if (!s) return null;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return "invalid";
  return Math.round(Number(normalized) * 100);
}

/** Cent → Eingabewert mit Dezimalkomma („149,90“). */
export const centsToInput = (cents: number | null | undefined) => (cents == null ? "" : (cents / 100).toFixed(2).replace(".", ","));

/** IBAN-Prüfung (Format + Prüfziffer nach ISO 13616). */
export function normalizeIban(raw: unknown): string | null | "invalid" {
  const s = String(raw ?? "").replace(/\s/g, "").toUpperCase();
  if (!s) return null;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return "invalid";
  const rearranged = s.slice(4) + s.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const d of digits) rem = (rem * 10 + Number(d)) % 97;
  return rem === 1 ? s : "invalid";
}
