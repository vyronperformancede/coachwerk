import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_RULE, PROGRESSION_METHODS, type ProgressionMethod, type ProgressionRule, type SessionRow, type SetRow } from "@/lib/training/analytics";
import { loadTodayPlan } from "@/server/training";
import { getLocale } from "@/i18n/server";
import { snapshotExerciseName } from "@/lib/exercise-name";

const MAX_SETS = 20000;

/** Dokumentierte Einheiten und Sätze eines Kunden in einem Zeitraum (RLS: nur berechtigte Personen). */
export async function loadTrainingData(clientId: string, from: string, to: string): Promise<{ sessions: SessionRow[]; sets: SetRow[]; truncated: boolean }> {
  const [supabase, locale] = await Promise.all([createClient(), getLocale()]);
  const toExcl = new Date(`${to}T00:00:00Z`);
  toExcl.setUTCDate(toExcl.getUTCDate() + 1);
  const { data: sess } = await supabase.from("workout_sessions")
    .select("id, started_at, finished_at, paused_seconds, perceived_exertion, status")
    .eq("client_id", clientId).gte("started_at", `${from}T00:00:00Z`).lt("started_at", toExcl.toISOString())
    .order("started_at").limit(2000);
  const sessions: SessionRow[] = (sess ?? []).map((s) => ({
    id: s.id, startedAt: s.started_at, finishedAt: s.finished_at, pausedSeconds: s.paused_seconds,
    perceivedExertion: s.perceived_exertion, status: s.status,
  }));
  if (!sessions.length) return { sessions, sets: [], truncated: false };
  const started = new Map(sessions.map((s) => [s.id, s.startedAt]));
  const ids = sessions.map((s) => s.id);
  const sets: SetRow[] = [];
  // In Blöcken laden (URL-Länge), Reihenfolge über Einheit
  for (let i = 0; i < ids.length && sets.length < MAX_SETS; i += 150) {
    const { data } = await supabase.from("workout_sets")
      .select("session_id, exercise_id, exercise_name, set_type, weight_kg, reps, rpe, rir, completed, exercises(primary_muscle, name_de, name_en, name_tr)")
      .in("session_id", ids.slice(i, i + 150)).limit(MAX_SETS);
    for (const r of data ?? []) {
      sets.push({
        sessionId: r.session_id, startedAt: started.get(r.session_id)!, exerciseId: r.exercise_id,
        exerciseName: snapshotExerciseName(r.exercise_name, r.exercises as { name_de: string; name_en: string | null; name_tr: string | null } | null, locale),
        muscle: (r.exercises as { primary_muscle: string } | null)?.primary_muscle ?? null, setType: r.set_type,
        weightKg: r.weight_kg == null ? null : Number(r.weight_kg), reps: r.reps, rpe: r.rpe == null ? null : Number(r.rpe), rir: r.rir, completed: r.completed,
      });
    }
  }
  return { sessions, sets, truncated: sets.length >= MAX_SETS };
}

/** Wirksame Progressionsregel: kundenspezifisch, sonst Organisationsstandard, sonst Systemstandard. */
export async function loadProgressionRule(orgId: string, clientId: string): Promise<ProgressionRule & { scope: "client" | "org" | "default" }> {
  const supabase = await createClient();
  const { data } = await supabase.from("progression_rules")
    .select("client_id, method, increment_kg, rep_step, plateau_sessions, deload_percent")
    .eq("organization_id", orgId).or(`client_id.eq.${clientId},client_id.is.null`);
  const row = (data ?? []).find((r) => r.client_id === clientId) ?? (data ?? []).find((r) => r.client_id === null);
  if (!row) return { ...DEFAULT_RULE, scope: "default" };
  return {
    method: (PROGRESSION_METHODS as readonly string[]).includes(row.method) ? (row.method as ProgressionMethod) : "double",
    incrementKg: Number(row.increment_kg), repStep: row.rep_step, plateauSessions: row.plateau_sessions, deloadPercent: row.deload_percent,
    scope: row.client_id ? "client" : "org",
  };
}

/** Aktueller Plan (Woche) des Kunden inkl. Programminformation für Freigaben. */
export async function loadCurrentPlan(clientId: string, today: string) {
  const supabase = await createClient();
  const { assignment, plan } = await loadTodayPlan(clientId, today);
  if (!assignment || !plan) return null;
  const { data: program } = await supabase.from("workout_programs").select("id, name, client_id").eq("id", assignment.program_id).maybeSingle();
  const { data: draft } = await supabase.from("workout_program_versions").select("id").eq("program_id", assignment.program_id).eq("status", "draft").maybeSingle();
  return { assignment, plan, program, individual: program?.client_id === clientId, hasDraft: !!draft };
}
