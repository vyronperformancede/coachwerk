import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadClientReport, type ClientReportData } from "@/server/reporting";

export const REPORT_SECTIONS = ["training", "nutrition", "checkins", "activities", "progress", "tasks", "habits"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

export interface ReportSnapshot {
  report: ClientReportData;
  tasks: { done: { title: string; completedAt: string | null }[]; open: { title: string; dueAt: string | null }[] };
}

/** Kennzahlen eines Berichtszeitraums aus dokumentierten Daten (Rechte der angemeldeten Person, RLS). */
export async function buildReportSnapshot(clientId: string, from: string, to: string): Promise<ReportSnapshot | null> {
  const supabase = await createClient();
  const report = await loadClientReport(clientId, from, to);
  if (!report) return null;
  const [{ data: done }, { data: open }] = await Promise.all([
    supabase.from("tasks").select("title, completed_at").eq("client_id", clientId).eq("audience", "client").eq("status", "done")
      .gte("completed_at", `${from}T00:00:00Z`).lte("completed_at", `${to}T23:59:59Z`).order("completed_at").limit(50),
    supabase.from("tasks").select("title, due_at").eq("client_id", clientId).eq("audience", "client").in("status", ["open", "in_progress"]).order("due_at", { nullsFirst: false }).limit(50),
  ]);
  return {
    report,
    tasks: {
      done: (done ?? []).map((d) => ({ title: d.title, completedAt: d.completed_at })),
      open: (open ?? []).map((o) => ({ title: o.title, dueAt: o.due_at })),
    },
  };
}
