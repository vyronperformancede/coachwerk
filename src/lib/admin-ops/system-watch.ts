/** Systemwächter: bewertet Kennzahlen und gleicht sie mit offenen Störungen ab (reine Logik, testbar). */
export type WatchKey = "database" | "auth" | "jobs" | "emails" | "automations" | "errors";
export type Severity = "degraded" | "down";
export type HealthState = "ok" | "degraded" | "down";

export interface WatchMetrics {
  lastJobAt: string | null;
  emailsFailed1h: number;
  emailsStuck: number;
  automationsFailed1h: number;
  errors1h: number;
}
export interface WatchInput {
  metrics: WatchMetrics;
  health: { database: HealthState; auth: HealthState };
  smtpConfigured: boolean;
  now: Date;
}
export interface Finding { key: WatchKey; severity: Severity; isPublic: boolean; detail: Record<string, number> }

export const WATCH_LIMITS = {
  jobLateMinutes: 45,
  jobDownMinutes: 180,
  emailsFailed1h: 5,
  emailsStuck: 10,
  automationsFailed1h: 10,
  errors1h: 30,
  errorsDown1h: 150,
} as const;

/** Öffentlich sichtbar sind nur Datenbank und Anmeldung. */
export const PUBLIC_KEYS: readonly WatchKey[] = ["database", "auth"];

export function evaluateWatch({ metrics: m, health, smtpConfigured, now }: WatchInput): Finding[] {
  const out: Finding[] = [];
  for (const key of ["database", "auth"] as const) {
    if (health[key] !== "ok") out.push({ key, severity: health[key] === "down" ? "down" : "degraded", isPublic: true, detail: {} });
  }
  if (m.lastJobAt) {
    const minutes = Math.round((now.getTime() - new Date(m.lastJobAt).getTime()) / 60000);
    if (minutes >= WATCH_LIMITS.jobLateMinutes) {
      out.push({ key: "jobs", severity: minutes >= WATCH_LIMITS.jobDownMinutes ? "down" : "degraded", isPublic: false, detail: { minutes } });
    }
  }
  const stuck = smtpConfigured ? m.emailsStuck : 0;
  if (m.emailsFailed1h >= WATCH_LIMITS.emailsFailed1h || stuck >= WATCH_LIMITS.emailsStuck) {
    out.push({ key: "emails", severity: "degraded", isPublic: false, detail: { failed: m.emailsFailed1h, stuck } });
  }
  if (m.automationsFailed1h >= WATCH_LIMITS.automationsFailed1h) {
    out.push({ key: "automations", severity: "degraded", isPublic: false, detail: { failed: m.automationsFailed1h } });
  }
  if (m.errors1h >= WATCH_LIMITS.errors1h) {
    out.push({ key: "errors", severity: m.errors1h >= WATCH_LIMITS.errorsDown1h ? "down" : "degraded", isPublic: false, detail: { count: m.errors1h } });
  }
  return out;
}

export interface OpenIncident { id: string; check_key: string; severity: string }
export interface WatchPlan {
  /** Neue Störungen (E-Mail an Super-Admins). */
  open: Finding[];
  /** Weiterhin bestehende Störungen (Zeitpunkt/Schwere aktualisieren); `worse` = schlimmer geworden. */
  keep: { id: string; finding: Finding; worse: boolean }[];
  /** Behobene Störungen (E-Mail „wieder in Ordnung“). */
  resolve: { id: string; key: string }[];
}

export function planIncidents(openIncidents: OpenIncident[], findings: Finding[]): WatchPlan {
  const byKey = new Map(openIncidents.map((i) => [i.check_key, i]));
  const plan: WatchPlan = { open: [], keep: [], resolve: [] };
  for (const f of findings) {
    const cur = byKey.get(f.key);
    if (!cur) plan.open.push(f);
    else plan.keep.push({ id: cur.id, finding: f, worse: cur.severity === "degraded" && f.severity === "down" });
  }
  const seen = new Set(findings.map((f) => f.key));
  for (const i of openIncidents) if (!seen.has(i.check_key as WatchKey)) plan.resolve.push({ id: i.id, key: i.check_key });
  return plan;
}

export interface PublicIncident { component: string; severity: Severity; startedAt: string; resolvedAt: string | null }
export type DayState = "ok" | Severity;

/** Tagesbalken (ältester Tag zuerst, Berliner Datum) je Komponente und Verfügbarkeit in Prozent. */
export function statusBars(incidents: PublicIncident[], component: string, days: number, now: Date): { days: { date: string; state: DayState }[]; uptimePct: number } {
  const dayKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const list: { date: string; state: DayState }[] = [];
  const index = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKey(new Date(now.getTime() - i * 86400000));
    if (index.has(key)) continue;
    index.set(key, list.length);
    list.push({ date: key, state: "ok" });
  }
  const start = now.getTime() - days * 86400000;
  let downMs = 0;
  for (const inc of incidents) {
    if (inc.component !== component) continue;
    const from = Math.max(new Date(inc.startedAt).getTime(), start);
    const to = Math.min(inc.resolvedAt ? new Date(inc.resolvedAt).getTime() : now.getTime(), now.getTime());
    if (to < from) continue;
    // Eingeschränkt zählt halb
    downMs += (to - from) * (inc.severity === "down" ? 1 : 0.5);
    for (let t = from; t <= to; t += 3600000) {
      const i = index.get(dayKey(new Date(t)));
      if (i === undefined) continue;
      if (inc.severity === "down" || list[i].state === "ok") list[i].state = inc.severity;
    }
    const last = index.get(dayKey(new Date(to)));
    if (last !== undefined && (inc.severity === "down" || list[last].state === "ok")) list[last].state = inc.severity;
  }
  const total = days * 86400000;
  const uptimePct = Math.max(0, Math.round((1 - downMs / total) * 10000) / 100);
  return { days: list, uptimePct };
}
