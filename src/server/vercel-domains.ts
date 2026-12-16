import "server-only";

/**
 * Eigene Coach-Domains im Vercel-Projekt anlegen, prüfen und entfernen (REST-API, im Pro-Tarif ohne Zusatzkosten).
 * Benötigt VERCEL_API_TOKEN, VERCEL_PROJECT_ID und (bei Team-Projekten) VERCEL_TEAM_ID. Ohne Token: Status „manual“.
 */
const API = "https://api.vercel.com";

export type DomainCheck =
  | { state: "verified" }
  | { state: "pending"; records: DnsRecord[] }
  | { state: "manual" }
  | { state: "error" };
export interface DnsRecord { type: "A" | "CNAME" | "TXT"; name: string; value: string }

function config() {
  const token = process.env.VERCEL_API_TOKEN, project = process.env.VERCEL_PROJECT_ID;
  if (!token || !project) return null;
  const team = process.env.VERCEL_TEAM_ID;
  return { token, project, qs: team ? `?teamId=${encodeURIComponent(team)}` : "" };
}

export const vercelDomainsConfigured = () => config() !== null;

async function call(path: string, init: RequestInit = {}, extraQuery = "") {
  const c = config()!;
  const qs = extraQuery ? (c.qs ? `${c.qs}&${extraQuery}` : `?${extraQuery}`) : c.qs;
  return fetch(`${API}${path}${qs}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
}

interface DomainConfig { misconfigured?: boolean; recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] }

/** DNS-Einträge, die der Coach bei seinem Domain-Anbieter setzen muss (Vercel-Empfehlung, sonst Standardwerte). */
export function expectedRecords(domain: string, cfg?: DomainConfig): DnsRecord[] {
  const parts = domain.split(".");
  const best = <T extends { rank: number }>(l?: T[]) => (l ?? []).slice().sort((a, b) => a.rank - b.rank)[0];
  return parts.length === 2
    ? [{ type: "A", name: "@", value: best(cfg?.recommendedIPv4)?.value[0] ?? "216.150.1.1" }]
    : [{ type: "CNAME", name: parts.slice(0, -2).join("."), value: (best(cfg?.recommendedCNAME)?.value ?? "cname.vercel-dns.com").replace(/\.$/, "") }];
}

/** Domain im Projekt anlegen (idempotent) und Status prüfen. */
export async function addAndCheckDomain(domain: string): Promise<DomainCheck> {
  const c = config();
  if (!c) return { state: "manual" };
  const d = encodeURIComponent(domain);
  try {
    const add = await call(`/v10/projects/${encodeURIComponent(c.project)}/domains`, { method: "POST", body: JSON.stringify({ name: domain }) });
    // 409 = bereits in diesem Projekt; andere Fehler (z. B. Domain in fremdem Vercel-Konto) → Fehler
    if (!add.ok && add.status !== 409) return { state: "error" };
    const res = await call(`/v9/projects/${encodeURIComponent(c.project)}/domains/${d}`);
    if (!res.ok) return { state: "error" };
    const info = (await res.json()) as { verified?: boolean; verification?: { type: string; domain: string; value: string }[] };
    const cfgRes = await call(`/v6/domains/${d}/config`, {}, `projectIdOrName=${encodeURIComponent(c.project)}`);
    const cfg = cfgRes.ok ? ((await cfgRes.json()) as DomainConfig) : undefined;
    const records = expectedRecords(domain, cfg);
    if (!info.verified) {
      // Domain ist bereits in einem anderen Vercel-Konto: TXT-Nachweis nötig
      for (const v of info.verification ?? []) if (v.type === "TXT") records.push({ type: "TXT", name: v.domain.replace(`.${domain}`, "").replace(domain, "@"), value: v.value });
      await call(`/v9/projects/${encodeURIComponent(c.project)}/domains/${d}/verify`, { method: "POST" }).catch(() => null);
      return { state: "pending", records };
    }
    if (!cfg) return { state: "error" };
    return cfg.misconfigured === false ? { state: "verified" } : { state: "pending", records };
  } catch {
    return { state: "error" };
  }
}

/** Domain aus dem Projekt entfernen (Fehler werden ignoriert, die Domain ist danach bei uns ohnehin gelöscht). */
export async function removeDomain(domain: string) {
  const c = config();
  if (!c) return;
  await call(`/v9/projects/${encodeURIComponent(c.project)}/domains/${encodeURIComponent(domain)}`, { method: "DELETE" }).catch(() => null);
}

/** Anzuzeigende DNS-Einträge für eine noch nicht bestätigte Domain (Vercel-Empfehlung, ohne Token Standardwerte). */
export async function domainRecords(domain: string): Promise<DnsRecord[]> {
  const c = config();
  if (!c) return expectedRecords(domain);
  try {
    const res = await call(`/v6/domains/${encodeURIComponent(domain)}/config`, {}, `projectIdOrName=${encodeURIComponent(c.project)}`);
    return expectedRecords(domain, res.ok ? ((await res.json()) as DomainConfig) : undefined);
  } catch {
    return expectedRecords(domain);
  }
}
