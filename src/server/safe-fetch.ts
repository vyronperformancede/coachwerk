import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import { checkWebhookTarget, type Lookup } from "@/lib/api/ssrf";

const defaultLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true });

/**
 * HTML einer öffentlichen Webseite laden (Rezept-Import): nur https, Port 443, keine privaten Adressen (vor jedem
 * Sprung geprüft), höchstens 3 Weiterleitungen, 8 s, 3 MB, nur text/html. Keine Cookies, kein Referrer.
 */
export async function fetchPublicHtml(raw: string, deps: { fetchImpl?: typeof fetch; lookup?: Lookup } = {}): Promise<{ ok: true; html: string; url: string } | { ok: false; error: string }> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const lookup = deps.lookup ?? defaultLookup;
  let url = raw.trim();
  for (let hop = 0; hop <= 3; hop++) {
    const blocked = await checkWebhookTarget(url, lookup);
    if (blocked) return { ok: false, error: blocked === "dns" ? "unreachable" : "blocked" };
    let res: Response;
    try {
      res = await fetchImpl(url, {
        redirect: "manual", signal: AbortSignal.timeout(8_000), credentials: "omit", referrerPolicy: "no-referrer",
        headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "Mozilla/5.0 (compatible; A-I-1 RecipeImport)" },
      });
    } catch { return { ok: false, error: "unreachable" }; }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, error: "unreachable" };
      url = new URL(loc, url).toString();
      continue;
    }
    if (!res.ok) return { ok: false, error: "unreachable" };
    if (!/text\/html|application\/xhtml/i.test(res.headers.get("content-type") ?? "")) return { ok: false, error: "notHtml" };
    const reader = res.body?.getReader();
    if (!reader) return { ok: false, error: "unreachable" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 3_000_000) { await reader.cancel(); return { ok: false, error: "tooLarge" }; }
      chunks.push(value);
    }
    return { ok: true, html: new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks)), url };
  }
  return { ok: false, error: "unreachable" };
}
