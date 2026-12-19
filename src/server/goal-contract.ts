import "server-only";
import { createClient } from "@/lib/supabase/server";
import { contractProgress, milestoneState, type Milestone, type MilestoneState } from "@/lib/goal-contract";

export interface ContractView {
  id: string; title: string; goal: string; start_date: string; end_date: string | null;
  status: "active" | "completed" | "cancelled";
  coachName: string | null; coach_signed_at: string; client_signature: string | null; client_signed_at: string | null;
  milestones: (Milestone & MilestoneState)[]; reached: number; total: number;
}

/** Aktiven (sonst neuesten) Zielvertrag eines Kunden mit Meilenstein-Stand laden (RLS). */
export async function loadContract(clientId: string, today: string): Promise<ContractView | null> {
  const supabase = await createClient();
  const { data: rows } = await supabase.from("goal_contracts").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(5);
  const c = rows?.find((r) => r.status === "active") ?? rows?.[0];
  if (!c) return null;
  const ms = (Array.isArray(c.milestones) ? c.milestones : []) as unknown as Milestone[];
  const keys = [...new Set(ms.map((m) => m.metric_key))];
  const [{ data: meas }, { data: coach }] = await Promise.all([
    keys.length ? supabase.from("body_measurements").select("metric_key, value, measured_on").eq("client_id", clientId).in("metric_key", keys).gte("measured_on", c.start_date)
      .order("measured_on", { ascending: false }).limit(200) : Promise.resolve({ data: [] as { metric_key: string; value: number; measured_on: string }[] }),
    c.coach_signed_name || !c.coach_signed_by ? Promise.resolve({ data: null }) : supabase.from("profiles").select("full_name").eq("id", c.coach_signed_by).maybeSingle(),
  ]);
  const milestones = ms.map((m) => {
    const cur = meas?.find((x) => x.metric_key === m.metric_key);
    return { ...m, ...milestoneState(m, cur ? Number(cur.value) : null, today) };
  });
  return {
    id: c.id, title: c.title, goal: c.goal, start_date: c.start_date, end_date: c.end_date, status: c.status as ContractView["status"],
    coachName: c.coach_signed_name ?? coach?.full_name ?? null, coach_signed_at: c.coach_signed_at, client_signature: c.client_signature, client_signed_at: c.client_signed_at,
    milestones, ...contractProgress(milestones),
  };
}
