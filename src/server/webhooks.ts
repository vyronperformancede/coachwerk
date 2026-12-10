import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import { createServiceClient } from "@/lib/supabase/server";
import { signWebhook } from "@/lib/api/keys";
import { checkWebhookTarget, type Lookup } from "@/lib/api/ssrf";

const defaultLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true });

/**
 * Ausgehende Webhooks zustellen (Systemjob). Ziel wird vor jedem Versand gegen private Netze geprüft,
 * Weiterleitungen werden nicht verfolgt, Zeitlimit 10 s. Nur 2xx gilt als zugestellt.
 */
export async function deliverWebhooks(limit = 50, deps: { fetchImpl?: typeof fetch; lookup?: Lookup } = {}) {
  const db = createServiceClient();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const lookup = deps.lookup ?? defaultLookup;
  const { data, error } = await db.rpc("claim_webhook_deliveries", { p_limit: limit });
  if (error) return "error";
  let ok = 0, failed = 0;
  for (const d of data ?? []) {
    let status: number | null = null; let err: string | null = null;
    const blocked = await checkWebhookTarget(d.url, lookup);
    if (blocked) err = `target_${blocked}`;
    else {
      const body = JSON.stringify(d.payload);
      try {
        const res = await fetchImpl(d.url, {
          method: "POST", body, redirect: "manual", signal: AbortSignal.timeout(10_000),
          headers: {
            "Content-Type": "application/json", "User-Agent": "VYRON-A-I-1-Webhooks/1",
            "X-Vyron-Event": d.event_type, "X-Vyron-Delivery": d.id, "X-Vyron-Signature": signWebhook(d.secret, body),
          },
        });
        status = res.status;
        await res.body?.cancel().catch(() => undefined);
        if (res.status < 200 || res.status >= 300) err = `http_${res.status}`;
      } catch (e) {
        err = e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network";
      }
    }
    await db.rpc("finish_webhook_delivery", { p_id: d.id, p_ok: !err, p_status: status as number, p_error: err as string });
    if (err) failed++; else ok++;
  }
  return { sent: ok, failed };
}
