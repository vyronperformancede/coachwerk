import "server-only";

/**
 * Einfaches In-Memory-Rate-Limit (Sliding Window) pro Schlüssel.
 * Hinweis: gilt pro Server-Instanz. Für horizontale Skalierung durch
 * Redis/Upstash o. ä. ersetzen (siehe SECURITY.md). Supabase Auth hat
 * zusätzlich eigene Limits für Login/Signup/Reset.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.every((t) => now - t >= windowMs)) buckets.delete(k);
  }
  return true;
}
