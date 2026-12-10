import "server-only";
import { headers } from "next/headers";

import { pickClientIp } from "./ip";
import { isSafeInternalPath } from "./safe-path";

/** Client-IP für Rate Limits. `TRUSTED_PROXY_HOPS` = Anzahl eigener Proxys vor der App (Vercel: 1, Standard). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return pickClientIp(h.get("x-forwarded-for"), h.get("x-real-ip"), Number(process.env.TRUSTED_PROXY_HOPS ?? "1"));
}

/** Nur relative, interne Weiterleitungsziele zulassen (Open-Redirect-Schutz). */
export function safeNext(next: unknown, fallback = "/app"): string {
  return isSafeInternalPath(next) ? next : fallback;
}
