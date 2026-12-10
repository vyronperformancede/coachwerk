import { isIP } from "node:net";

/** Schutz vor Server-Side Request Forgery: Webhook-Ziele dürfen nur öffentliche Adressen sein. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s === "::" || s === "::1") return true;
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(s) || s.startsWith("64:ff9b:") || s.startsWith("2001:db8");
  }
  return true;
}

export type Lookup = (host: string) => Promise<{ address: string }[]>;

/** Prüft nur die URL-Form und IP-/Hostnamen-Literale (ohne DNS). Liefert einen Fehlercode oder null. */
export function checkWebhookUrl(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw); } catch { return "invalid_url"; }
  if (url.protocol !== "https:" || url.username || url.password || raw.length > 500) return "invalid_url";
  if (url.port && url.port !== "443") return "port";
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") && !isIP(host)) return "private";
  if (isIP(host) && isPrivateAddress(host)) return "private";
  return null;
}

/** Prüft URL-Form und alle aufgelösten Adressen (vor jedem Versand). Liefert einen Fehlercode oder null. */
export async function checkWebhookTarget(raw: string, lookup: Lookup): Promise<string | null> {
  const syntax = checkWebhookUrl(raw);
  if (syntax) return syntax;
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return null;
  let addrs: { address: string }[];
  try { addrs = await lookup(host); } catch { return "dns"; }
  if (!addrs.length) return "dns";
  return addrs.some((a) => isPrivateAddress(a.address)) ? "private" : null;
}
