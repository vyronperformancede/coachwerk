import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PlanKind = "training" | "nutrition";

export interface BulkSource { key: string; name: string; clients: { id: string; name: string; individual: boolean; status: string; start: string }[] }
export interface BulkTarget { id: string; name: string; template: boolean }

type Row = {
  id: string; client_id: string; status: string; start_date: string; program_id?: string; plan_id?: string;
  workout_programs?: { id: string; name: string; derived_from: string | null; client_id: string | null } | null;
  nutrition_plans?: { id: string; name: string; derived_from: string | null; client_id: string | null } | null;
  clients: { first_name: string; last_name: string } | null;
};

/** Laufende Zuweisungen gruppiert nach Ursprungsplan (individuelle Kopien zählen zum Original) und mögliche Zielpläne. */
export async function loadBulkPlanData(kind: PlanKind): Promise<{ sources: BulkSource[]; targets: BulkTarget[] }> {
  const supabase = await createClient();
  const isT = kind === "training";
  const [assign, plans] = await Promise.all([
    isT
      ? supabase.from("program_assignments").select("id, client_id, status, start_date, program_id, workout_programs(id, name, derived_from, client_id), clients(first_name, last_name)").in("status", ["active", "scheduled"]).limit(2000)
      : supabase.from("nutrition_assignments").select("id, client_id, status, start_date, plan_id, nutrition_plans(id, name, derived_from, client_id), clients(first_name, last_name)").in("status", ["active", "scheduled"]).limit(2000),
    isT
      ? supabase.from("workout_programs").select("id, name, is_template, workout_program_versions!inner(status)").is("client_id", null).is("archived_at", null).neq("workout_program_versions.status", "draft").order("name").limit(300)
      : supabase.from("nutrition_plans").select("id, name, is_template, nutrition_plan_versions!inner(status)").is("client_id", null).is("archived_at", null).eq("nutrition_plan_versions.status", "published").order("name").limit(300),
  ]);
  const rows = (assign.data ?? []) as unknown as Row[];
  const names = new Map<string, string>();
  for (const p of plans.data ?? []) names.set(p.id, p.name);
  const groups = new Map<string, BulkSource>();
  for (const r of rows) {
    const plan = isT ? r.workout_programs : r.nutrition_plans;
    if (!plan || !r.clients) continue;
    const key = plan.client_id && plan.derived_from ? plan.derived_from : plan.id;
    const g = groups.get(key) ?? { key, name: names.get(key) ?? plan.name, clients: [] };
    if (!g.clients.some((c) => c.id === r.client_id)) {
      g.clients.push({ id: r.client_id, name: `${r.clients.first_name} ${r.clients.last_name}`.trim(), individual: !!plan.client_id, status: r.status, start: r.start_date });
    }
    groups.set(key, g);
  }
  const sources = [...groups.values()].map((g) => ({ ...g, clients: g.clients.sort((a, b) => a.name.localeCompare(b.name)) })).sort((a, b) => b.clients.length - a.clients.length || a.name.localeCompare(b.name));
  const seen = new Set<string>();
  const targets = (plans.data ?? []).filter((p) => !seen.has(p.id) && seen.add(p.id)).map((p) => ({ id: p.id, name: p.name, template: p.is_template }));
  return { sources, targets };
}
