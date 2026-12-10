/**
 * Ermittelt die Client-IP aus Proxy-Headern, ohne gefälschten Angaben zu vertrauen.
 * `x-forwarded-for` wird von jedem Proxy rechts ergänzt; nur die letzten `trustedHops` Einträge stammen von
 * eigenen, vertrauenswürdigen Proxys. Die Client-IP ist daher der Eintrag `trustedHops` Stellen von rechts.
 * Auf Vercel wird der Header von der Plattform überschrieben (1 Hop = Standard).
 */
export function pickClientIp(xff: string | null, realIp: string | null, trustedHops: number): string {
  const hops = Number.isInteger(trustedHops) && trustedHops >= 0 && trustedHops <= 10 ? trustedHops : 1;
  if (hops === 0) return "unknown"; // Kein Proxy: Header sind vollständig vom Client kontrollierbar
  const parts = (xff ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const candidate = parts.length >= hops ? parts[parts.length - hops] : realIp?.trim();
  return candidate && /^[0-9a-fA-F:.]{2,45}$/.test(candidate) ? candidate : "unknown";
}
