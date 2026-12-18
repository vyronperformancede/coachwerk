import "server-only";
import { createClient } from "@/lib/supabase/server";
import { findTwins, kgPer4Weeks, templateEffects, type AssignmentOutcome, type TemplateEffect, type TwinProfile } from "@/lib/coach-insights";

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const ageOf = (birth: string | null, today: string) => (birth ? Math.floor((ms(today) - ms(birth)) / (365.25 * DAY)) : null);

/** N19: Kennzahlen der letzten 4 Wochen (RLS: Coach sieht eigene Kunden, Inhaber alle). */
export async function loadCapacityStats(today: string) {
  const supabase = await createClient();
  const since = iso(ms(today) - 28 * DAY);
  const { data: clients } = await supabase.from("clients").select("id, user_id").eq("status", "active").is("archived_at", null).limit(2000);
  const ids = (clients ?? []).map((c) => c.id);
  const userIds = (clients ?? []).map((c) => c.user_id).filter((x): x is string => Boolean(x));
  const [{ count: checkins }, { count: messages }] = await Promise.all([
    ids.length ? supabase.from("checkins").select("id", { count: "exact", head: true }).in("client_id", ids).gte("due_date", since).lte("due_date", today)
      : Promise.resolve({ count: 0 }),
    userIds.length ? supabase.from("messages").select("id", { count: "exact", head: true }).in("sender_id", userIds.slice(0, 500)).gte("created_at", `${since}T00:00:00Z`).is("deleted_at", null)
      : Promise.resolve({ count: 0 }),
  ]);
  return { activeClients: ids.length, checkinsPerWeek: Math.round(((checkins ?? 0) / 4) * 10) / 10, messagesPerWeek: Math.round(((messages ?? 0) / 4) * 10) / 10 };
}

/** N16: Wirkung eigener Trainings-Vorlagen über alle (sichtbaren) Kunden der letzten 12 Monate. */
export async function loadPlanEffects(today: string): Promise<(TemplateEffect & { name: string })[]> {
  const supabase = await createClient();
  const since = iso(ms(today) - 365 * DAY);
  const { data: assigns } = await supabase.from("program_assignments").select("client_id, start_date, end_date, program_id")
    .neq("status", "cancelled").gte("start_date", since).lte("start_date", iso(ms(today) - 14 * DAY)).limit(1000);
  if (!assigns?.length) return [];
  const { data: programs } = await supabase.from("workout_programs").select("id, name, derived_from, is_template").in("id", [...new Set(assigns.map((a) => a.program_id))]);
  const tplOf = new Map((programs ?? []).map((p) => [p.id, p.derived_from ?? (p.is_template ? p.id : null)]));
  const tplIds = [...new Set([...tplOf.values()].filter((x): x is string => Boolean(x)))];
  if (!tplIds.length) return [];
  const { data: templates } = await supabase.from("workout_programs").select("id, name").in("id", tplIds);
  const names = new Map((templates ?? []).map((p) => [p.id, p.name]));
  const clientIds = [...new Set(assigns.map((a) => a.client_id))];
  const [{ data: weights }, { data: checkins }, { data: sessions }] = await Promise.all([
    supabase.from("body_measurements").select("client_id, measured_on, value").in("client_id", clientIds).eq("metric_key", "weight").gte("measured_on", since).limit(20000),
    supabase.from("checkins").select("client_id, due_date, status").in("client_id", clientIds).gte("due_date", since).lte("due_date", today).limit(20000),
    supabase.from("workout_sessions").select("client_id, finished_at").in("client_id", clientIds).eq("status", "completed").gte("finished_at", `${since}T00:00:00Z`).limit(20000),
  ]);
  const rows: AssignmentOutcome[] = [];
  for (const a of assigns) {
    const templateId = tplOf.get(a.program_id);
    if (!templateId || !names.has(templateId)) continue;
    const end = a.end_date && a.end_date < today ? a.end_date : today;
    const inWin = (d: string) => d >= a.start_date && d <= end;
    const w = (weights ?? []).filter((x) => x.client_id === a.client_id && inWin(x.measured_on)).map((x) => ({ date: x.measured_on, kg: Number(x.value) }));
    const c = (checkins ?? []).filter((x) => x.client_id === a.client_id && inWin(x.due_date));
    const done = c.filter((x) => x.status !== "open").length;
    const s = (sessions ?? []).filter((x) => x.client_id === a.client_id && x.finished_at && inWin(x.finished_at.slice(0, 10))).length;
    const weeks = Math.max(1, (ms(end) - ms(a.start_date)) / (7 * DAY));
    rows.push({ templateId, kgPer4w: kgPer4Weeks(w), checkinRate: c.length ? done / c.length : null, workoutsPerWeek: s / weeks });
  }
  return templateEffects(rows).map((e) => ({ ...e, name: names.get(e.templateId) ?? "" }));
}

export interface TwinView { id: string; name: string; score: number; kg12w: number | null; checkinRate: number | null; plan: string | null; weeks: number }

/** N15: frühere Kunden mit ähnlichem Start und was bei ihnen funktioniert hat (nur Kunden mit ≥ 8 Wochen Betreuung). */
export async function loadTwins(clientId: string, today: string): Promise<TwinView[]> {
  const supabase = await createClient();
  const { data: clients } = await supabase.from("clients").select("id, first_name, last_name, goals, training_experience, birth_date, coaching_start, created_at, is_demo").limit(2000);
  if (!clients?.length) return [];
  const startOf = (c: { coaching_start: string | null; created_at: string }) => c.coaching_start ?? c.created_at.slice(0, 10);
  const ids = clients.map((c) => c.id);
  const { data: weights } = await supabase.from("body_measurements").select("client_id, measured_on, value").in("client_id", ids).eq("metric_key", "weight").order("measured_on").limit(20000);
  const firstKg = new Map<string, number>();
  for (const w of weights ?? []) if (!firstKg.has(w.client_id)) firstKg.set(w.client_id, Number(w.value));
  const prof = (c: (typeof clients)[number]): TwinProfile => ({ id: c.id, goal: c.goals, experience: c.training_experience, age: ageOf(c.birth_date, today), startKg: firstKg.get(c.id) ?? null });
  const me = clients.find((c) => c.id === clientId);
  if (!me) return [];
  const pool = clients.filter((c) => c.id !== clientId && (ms(today) - ms(startOf(c))) / DAY >= 56);
  const twins = findTwins(prof(me), pool.map(prof));
  if (!twins.length) return [];
  const twinIds = twins.map((t) => t.id);
  const [{ data: checkins }, { data: assigns }] = await Promise.all([
    supabase.from("checkins").select("client_id, due_date, status").in("client_id", twinIds).lte("due_date", today).limit(5000),
    supabase.from("program_assignments").select("client_id, program_id, start_date").in("client_id", twinIds).order("start_date").limit(500),
  ]);
  const progIds = [...new Set((assigns ?? []).map((a) => a.program_id))];
  const { data: programs } = progIds.length ? await supabase.from("workout_programs").select("id, name").in("id", progIds) : { data: [] as { id: string; name: string }[] };
  return twins.map(({ id, score }) => {
    const c = clients.find((x) => x.id === id)!;
    const start = startOf(c);
    const end = iso(ms(start) + 84 * DAY);
    const w = (weights ?? []).filter((x) => x.client_id === id && x.measured_on >= start && x.measured_on <= end);
    const kg12w = w.length >= 2 ? Math.round((Number(w.at(-1)!.value) - Number(w[0].value)) * 10) / 10 : null;
    const ci = (checkins ?? []).filter((x) => x.client_id === id);
    const done = ci.filter((x) => x.status !== "open").length;
    const first = (assigns ?? []).find((a) => a.client_id === id);
    return {
      id, score, name: [c.first_name, c.last_name].filter(Boolean).join(" "), kg12w,
      checkinRate: ci.length ? Math.round((done / ci.length) * 100) / 100 : null,
      plan: first ? (programs ?? []).find((p) => p.id === first.program_id)?.name ?? null : null,
      weeks: Math.round((ms(today) - ms(start)) / (7 * DAY)),
    };
  });
}
