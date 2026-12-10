import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { RoadmapEntry, RoadmapKind } from "@/lib/roadmap";

/**
 * Roadmap eines Kunden: eigene Einträge plus abgeleitete Termine aus den Modulen (Check-ins, Termine, Aufgaben,
 * Trainings- und Ernährungszuweisungen, Ziele). RLS bestimmt, was sichtbar ist (Kunde: nur freigegebene Einträge).
 */
export async function loadRoadmap(clientId: string, mode: "coach" | "client") {
  const supabase = await createClient();
  const base = mode === "coach" ? "/app" : "/kunde";
  const [{ data: items }, { data: checkins }, { data: appts }, { data: tasks }, { data: programs }, { data: nutrition }, { data: goals }] = await Promise.all([
    supabase.from("roadmap_items").select("id, kind, title, description, start_date, end_date, status, visible_to_client, library_item_id, program_id, nutrition_plan_id").eq("client_id", clientId).order("start_date").limit(500),
    supabase.from("checkins").select("id, title, due_date, status").eq("client_id", clientId).order("due_date", { ascending: false }).limit(60),
    supabase.from("appointments").select("id, title, starts_at, status").eq("client_id", clientId).neq("status", "cancelled").order("starts_at", { ascending: false }).limit(60),
    supabase.from("tasks").select("id, title, due_at, status, audience").eq("client_id", clientId).not("due_at", "is", null).neq("status", "cancelled").order("due_at", { ascending: false }).limit(60),
    supabase.from("program_assignments").select("id, start_date, end_date, status, program_id, workout_programs(name)").eq("client_id", clientId).neq("status", "cancelled").limit(30),
    supabase.from("nutrition_assignments").select("id, start_date, end_date, status, plan_id, nutrition_plans(name)").eq("client_id", clientId).neq("status", "cancelled").limit(30),
    supabase.from("goals").select("id, metric_key, target_value, start_date, target_date, status").eq("client_id", clientId).neq("status", "cancelled").limit(30),
  ]);
  const entries: RoadmapEntry[] = [];
  for (const i of items ?? []) {
    entries.push({ id: i.id, kind: i.kind as RoadmapKind, title: i.title, start: i.start_date, end: i.end_date, status: i.status as RoadmapEntry["status"], source: "roadmap",
      href: i.library_item_id ? (mode === "coach" ? `/app/bibliothek/${i.library_item_id}` : `/kunde/dokumente/${i.library_item_id}`) : i.program_id && mode === "coach" ? `/app/training/${i.program_id}` : undefined });
  }
  for (const c of checkins ?? []) entries.push({ id: `c-${c.id}`, kind: "checkin", title: c.title, start: c.due_date, end: null, status: c.status === "open" ? "planned" : "done", source: "checkin", href: mode === "coach" ? `/app/check-ins/${c.id}` : `/kunde/check-ins/${c.id}` });
  for (const a of appts ?? []) entries.push({ id: `a-${a.id}`, kind: "appointment", title: a.title, start: a.starts_at.slice(0, 10), end: null, status: a.status === "scheduled" ? "planned" : "done", source: "appointment", href: `${base}/kalender` });
  for (const tk of tasks ?? []) {
    if (mode === "client" && tk.audience !== "client") continue;
    entries.push({ id: `t-${tk.id}`, kind: "task", title: tk.title, start: tk.due_at!.slice(0, 10), end: null, status: tk.status === "done" ? "done" : "planned", source: "task", href: `${base}/aufgaben` });
  }
  for (const p of programs ?? []) entries.push({ id: `p-${p.id}`, kind: "training_block", title: (p.workout_programs as { name: string } | null)?.name ?? "", start: p.start_date, end: p.end_date, status: p.status === "completed" ? "done" : "planned", source: "program", href: mode === "coach" ? `/app/training/${p.program_id}` : "/kunde/training" });
  for (const n of nutrition ?? []) entries.push({ id: `n-${n.id}`, kind: "nutrition_phase", title: (n.nutrition_plans as { name: string } | null)?.name ?? "", start: n.start_date, end: n.end_date, status: n.status === "completed" ? "done" : "planned", source: "nutrition", href: mode === "coach" ? `/app/ernaehrung/${n.plan_id}` : "/kunde/ernaehrung" });
  for (const g of goals ?? []) entries.push({ id: `g-${g.id}`, kind: "goal", title: g.metric_key, start: g.target_date ?? g.start_date, end: null, status: g.status === "achieved" ? "done" : "planned", source: "goal", href: `${base}${mode === "coach" ? `/kunden/${clientId}` : ""}/fortschritt` });
  entries.sort((a, b) => a.start.localeCompare(b.start));
  return { items: items ?? [], entries };
}
