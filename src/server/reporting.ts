import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getLocale } from "@/i18n/server";
import { translateSnapshotNames } from "@/server/exercise-names";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { resolvePeriod, type Period, type PeriodPreset } from "@/lib/reporting";

export interface OrgReport {
  from: string; to: string; scope: "all" | "assigned";
  clients: { total: number; active: number; paused: number; onboarding: number; activeAtStart: number; activeAtEnd: number; new: number; cancelled: number; completed: number; churnRate: number | null; retentionRate: number | null; avgDurationMonths: number | null };
  contracts: { avgTermMonths: number | null; ending: number };
  revenue: { totalCents: number; payingClients: number; avgPerClientCents: number | null; openCents: number; currency: string } | null;
  checkins: { due: number; submitted: number; overdue: number; rate: number | null };
  training: { sessions: number; activeClients: number; trainingClients: number; participationRate: number | null; sessionsPerClientWeek: number | null };
  tasks: { total: number; done: number; rate: number | null };
  appointments: { scheduled: number; completed: number; cancelled: number; noShow: number };
  monthly: { month: string; new: number; cancelled: number; active: number; revenueCents: number | null }[];
  staff: { name: string; role: string; clients: number; checkinsReviewed: number; appointmentsHeld: number; tasksDone: number; messagesSent: number }[] | null;
}

export interface ClientReportData {
  from: string; to: string;
  training: {
    sessions: number; perWeek: number; minutes: number; sets: number; reps: number; volumeKg: number; avgRpe: number | null;
    byMuscle: { muscle: string; sets: number; volumeKg: number }[];
    topExercises: { name: string; sets: number; volumeKg: number; maxKg: number | null }[];
    records: { name: string; nameEn: string | null; kind: "e1rm" | "max_weight"; value: number; achievedAt: string }[];
  };
  weight: { first: number | null; last: number | null; count: number };
  checkins: { due: number; submitted: number; list: { title: string; dueDate: string; status: string }[] };
  habits: { title: string; logged: number; expected: number }[];
  nutrition: { daysLogged: number; avgKcal: number | null; avgProteinG: number | null; waterDays: number };
  activities: { count: number; minutes: number; distanceKm: number; byType: { type: string; count: number; minutes: number }[] };
}

/** Zeitraum aus Suchparametern in der Zeitzone der Organisation. */
export async function periodFor(orgId: string, sp: Record<string, string | string[] | undefined>, fallback: PeriodPreset = "30", maxDays = 1100): Promise<Period & { today: string }> {
  const tz = await loadOrgTz(orgId);
  const today = isoDateInTz(new Date(requestTime()), tz);
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return { ...resolvePeriod(one("zeitraum"), one("von"), one("bis"), today, fallback, maxDays), today };
}

export async function loadOrgReport(orgId: string, from: string, to: string): Promise<OrgReport | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_report", { p_org: orgId, p_from: from, p_to: to });
  return error ? null : (data as unknown as OrgReport);
}

export async function loadClientReport(clientId: string, from: string, to: string): Promise<ClientReportData | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("client_report", { p_client: clientId, p_from: from, p_to: to });
  if (error) return null;
  const report = data as unknown as ClientReportData;
  // Übungsnamen sind Schnappschüsse aus den Sätzen: in die Sprache der Oberfläche übersetzen
  if (report?.training) {
    const tr = report.training;
    const name = await translateSnapshotNames([...tr.topExercises.map((e) => e.name), ...tr.records.map((r) => r.name)], await getLocale());
    report.training = { ...tr, topExercises: tr.topExercises.map((e) => ({ ...e, name: name(e.name) })), records: tr.records.map((r) => ({ ...r, name: name(r.name), nameEn: null })) };
  }
  return report;
}

/** Zeitraum für Kundenberichte: Woche, 30 Tage, gesamtes Coaching oder individuell. */
export async function clientPeriodFor(orgId: string, client: { coaching_start: string | null; created_at: string }, sp: Record<string, string | string[] | undefined>) {
  const base = await periodFor(orgId, sp, "30", 3660);
  if (sp.zeitraum !== "gesamt") return base;
  const start = (client.coaching_start ?? client.created_at.slice(0, 10)) > base.today ? base.today : (client.coaching_start ?? client.created_at.slice(0, 10));
  return { ...base, preset: "gesamt" as const, from: start };
}
