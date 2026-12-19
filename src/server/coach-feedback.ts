import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface FeedbackSettings { review_enabled: boolean; review_milestones: string[]; pulse_enabled: boolean; pulse_weeks: number }
export const DEFAULT_FEEDBACK: FeedbackSettings = { review_enabled: false, review_milestones: ["goal", "workouts_50", "weeks_12"], pulse_enabled: false, pulse_weeks: 8 };

export interface PulseStats { avg: number | null; answers: number; asked: number; promoters: number; passives: number; detractors: number }

/** Kennzahlen aus Puls-Antworten (NPS-artige Einteilung 9–10 / 7–8 / 0–6). */
export function pulseStats(rows: { score: number | null }[]): PulseStats {
  const answered = rows.filter((r) => r.score !== null).map((r) => r.score!);
  const avg = answered.length ? Math.round((answered.reduce((s, x) => s + x, 0) / answered.length) * 10) / 10 : null;
  return {
    avg, answers: answered.length, asked: rows.length,
    promoters: answered.filter((x) => x >= 9).length, passives: answered.filter((x) => x >= 7 && x <= 8).length, detractors: answered.filter((x) => x <= 6).length,
  };
}

export async function loadFeedbackOverview(orgId: string) {
  const supabase = await createClient();
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [{ data: settings }, { data: pulses }, { data: log }] = await Promise.all([
    supabase.from("coach_feedback_settings").select("review_enabled, review_milestones, pulse_enabled, pulse_weeks").eq("organization_id", orgId).maybeSingle(),
    supabase.from("client_pulses").select("id, client_id, asked_at, score, comment, answered_at, clients(first_name, last_name)").eq("organization_id", orgId).gte("asked_at", since).order("asked_at", { ascending: false }).limit(500),
    supabase.from("review_milestone_log").select("client_id, milestone, result, created_at, clients(first_name, last_name)").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(30),
  ]);
  const name = (c: { first_name: string; last_name: string } | null) => (c ? `${c.first_name} ${c.last_name}`.trim() : "");
  return {
    settings: (settings as FeedbackSettings | null) ?? DEFAULT_FEEDBACK,
    stats: pulseStats(pulses ?? []),
    recent: (pulses ?? []).filter((p) => p.answered_at).slice(0, 20).map((p) => ({ id: p.id, clientId: p.client_id, name: name(p.clients), score: p.score!, comment: p.comment, at: p.answered_at! })),
    log: (log ?? []).map((l) => ({ clientId: l.client_id, name: name(l.clients), milestone: l.milestone, result: l.result, at: l.created_at })),
  };
}

/** Offene Puls-Frage des Kunden (unbeantwortet, höchstens 14 Tage alt). */
export async function loadOpenPulse(clientId: string): Promise<{ id: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("client_pulses").select("id").eq("client_id", clientId).is("answered_at", null)
    .gte("asked_at", new Date(Date.now() - 14 * 86_400_000).toISOString()).order("asked_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}
