import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AssessmentTest } from "@/lib/assessments";
import type { AssessmentSession } from "@/components/assessments/comparison";

/** Lädt Tests eines Kunden mit Ergebnissen (RLS entscheidet über Sichtbarkeit). */
export async function loadAssessments(clientId: string) {
  const supabase = await createClient();
  const [{ data: rows }, { data: results }] = await Promise.all([
    supabase.from("assessments").select("id, title, tests, performed_on, coach_comment, visible_to_client").eq("client_id", clientId).order("performed_on", { ascending: false }).limit(100),
    supabase.from("assessment_results").select("assessment_id, test_key, value, note").eq("client_id", clientId),
  ]);
  return (rows ?? []).map((a) => {
    const own = (results ?? []).filter((r) => r.assessment_id === a.id);
    return {
      ...a,
      tests: a.tests as unknown as AssessmentTest[],
      results: Object.fromEntries(own.map((r) => [r.test_key, { value: r.value == null ? null : Number(r.value), note: r.note }])) as Record<string, { value: number | null; note: string | null }>,
    };
  });
}

export const toSessions = (list: Awaited<ReturnType<typeof loadAssessments>>): AssessmentSession[] =>
  list.map((a) => ({ id: a.id, title: a.title, date: a.performed_on, tests: a.tests, results: Object.fromEntries(Object.entries(a.results).map(([k, v]) => [k, v.value])) }));
