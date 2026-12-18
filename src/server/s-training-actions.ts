"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { activeDeload, DELOAD_DAYS, loadDeloadState } from "@/server/s-training";
import { DELOAD_DROP_SETS, DELOAD_WEIGHT_CUT } from "@/lib/workout/deload";
import { planDayExercises, type PlannedRow } from "@/lib/workout/day-template";
import { parseCircuits } from "@/lib/workout/circuit";
import type { KnownRecords } from "@/lib/workout/tracker-model";
import { OFFLINE_PACK_MAX_DAYS, type OfflineDay, type OfflinePack, type PackPrevious } from "@/lib/offline/plan-pack";

type Result = { ok: true } | { ok: false; error: string };
const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const n = (v: number | string | null) => (v === null ? null : Number(v));

/* ---------- Deload ---------- */

/** Vorschlag übernehmen: ab heute 7 Tage leichter (nur wenn gerade ein Vorschlag besteht). */
export async function acceptDeloadAction(): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`deload:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const today = isoDateInTz(new Date());
  const state = await loadDeloadState(clientId, today, null);
  if (state?.kind !== "suggest" && !(await suggestedIgnoringRecovery(clientId, today))) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("training_deloads").insert({
    id: randomUUID(), organization_id: membership.organizationId, client_id: clientId, status: "active",
    start_date: today, end_date: addDays(today, DELOAD_DAYS - 1), reasons: state?.kind === "suggest" ? state.reasons : [],
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training");
  return { ok: true };
}

// Der Vorschlag kann auf roten Tagen beruhen, die der Server hier nicht erneut lädt → großzügig prüfen
async function suggestedIgnoringRecovery(clientId: string, today: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("recovery_logs").select("log_date, sleep_minutes, resting_hr, hrv_ms")
    .eq("client_id", clientId).gte("log_date", addDays(today, -50)).lte("log_date", today).order("log_date").limit(60);
  return (await loadDeloadState(clientId, today, data ?? []))?.kind === "suggest";
}

/** „Nicht jetzt“: 14 Tage kein Vorschlag. */
export async function dismissDeloadAction(): Promise<Result> {
  const { membership, clientId } = await requireClient();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const { error } = await supabase.from("training_deloads").insert({
    id: randomUUID(), organization_id: membership.organizationId, client_id: clientId, status: "dismissed", start_date: today, end_date: today,
  });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training");
  return { ok: true };
}

/** Entlastungswoche vorzeitig beenden. */
export async function endDeloadAction(id: string): Promise<Result> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "errors.validation" };
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const { error } = await supabase.from("training_deloads").update({ status: "ended", end_date: today })
    .eq("id", id).eq("client_id", clientId).eq("status", "active");
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training");
  return { ok: true };
}

/* ---------- Trainingszeiten (Kalender-Abo) ---------- */

const scheduleSchema = z.object({
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  minutes: z.number().int().min(10).max(240),
  inFeed: z.boolean(),
});

export async function saveTrainingScheduleAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`tschedule:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = scheduleSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const weekdays = [...new Set(p.data.weekdays)].sort();
  const { error } = await supabase.from("training_schedules").upsert({
    client_id: clientId, organization_id: membership.organizationId, weekdays, start_time: p.data.time, minutes: p.data.minutes, in_feed: p.data.inFeed,
  }, { onConflict: "client_id" });
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/zeiten");
  return { ok: true };
}

export async function deleteTrainingScheduleAction(): Promise<Result> {
  const { clientId } = await requireClient();
  const supabase = await createClient();
  const { error } = await supabase.from("training_schedules").delete().eq("client_id", clientId);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/training/zeiten");
  return { ok: true };
}

/* ---------- Serien-Joker ---------- */

const jokerSchema = z.object({ habitId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export async function applyStreakJokerAction(payload: unknown): Promise<Result> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`joker:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = jokerSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("streak_jokers").insert({
    id: randomUUID(), organization_id: membership.organizationId, client_id: clientId, habit_id: p.data.habitId, joker_date: p.data.date,
  });
  if (error) {
    const m = error.message;
    return { ok: false, error: m.includes("joker_limit") ? "sTraining.joker.limit" : m.includes("joker_date") || m.includes("joker_habit") ? "errors.validation" : "errors.generic" };
  }
  revalidatePath("/kunde/gewohnheiten");
  revalidatePath("/kunde");
  return { ok: true };
}

/* ---------- Training ohne Netz ---------- */

/**
 * Packt die aktuelle Planwoche fürs Handy: Plantage als Tracker-Vorlage (inkl. Entlastungswoche),
 * letzte Leistung und Rekorde je Übung. Keine Gesundheits- oder Coach-Notizen außer den Übungshinweisen des Plans.
 */
export async function packOfflinePlanAction(): Promise<{ ok: true; pack: OfflinePack } | { ok: false; error: string }> {
  const { clientId, user } = await requireClient();
  if (!rateLimit(`offpack:${user.id}`, 6, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date());
  const { assignment, plan } = await loadTodayPlan(clientId, today);
  if (!assignment || !plan) return { ok: false, error: "sTraining.offline.noPlan" };
  const dayIds = plan.days.filter((d) => !d.is_rest && d.exercises.length).map((d) => d.key).slice(0, OFFLINE_PACK_MAX_DAYS);
  if (!dayIds.length) return { ok: false, error: "sTraining.offline.noPlan" };
  const supabase = await createClient();
  const { data: rows } = await supabase.from("workout_days")
    .select("id, name, day_index, circuits, workout_exercises(*, exercises(id, name_de, name_en, name_tr, measure, slug, organization_id, equipment, primary_muscle, difficulty))")
    .in("id", dayIds);
  const deload = await activeDeload(clientId, today);
  const days: OfflineDay[] = (rows ?? []).sort((a, b) => a.day_index - b.day_index).map((day) => {
    const circuits = parseCircuits(day.circuits);
    const exercises = planDayExercises((day.workout_exercises ?? []) as PlannedRow[], circuits, {
      t, locale, weightCut: deload ? DELOAD_WEIGHT_CUT : 0, dropSets: deload ? DELOAD_DROP_SETS : 0,
    });
    const title = (day.name || t(`training.weekdays.${day.day_index}` as MessageKey)).slice(0, 120);
    return {
      dayId: day.id, dayIndex: day.day_index, title,
      template: {
        assignment_id: assignment.id, workout_day_id: day.id, title, status: "in_progress", finished_at: null, paused_seconds: 0, paused_at: null,
        perceived_exertion: null, notes: "", exercises, circuits: circuits.map((c) => ({ ...c, run: null, result: null })), deletedSetIds: [], syncedAt: null,
      },
    };
  });
  const exerciseIds = [...new Set(days.flatMap((d) => d.template.exercises.map((e) => e.exercise_id)).filter((x): x is string => !!x))];
  const previous: PackPrevious = {};
  const records: KnownRecords = {};
  if (exerciseIds.length) {
    const [{ data: prevSets }, { data: prs }] = await Promise.all([
      supabase.from("workout_sets").select("exercise_id, session_id, set_index, weight_kg, reps, duration_seconds, distance_m")
        .eq("client_id", clientId).in("exercise_id", exerciseIds).eq("completed", true).neq("set_type", "warmup")
        .order("completed_at", { ascending: false }).limit(500),
      supabase.from("personal_records").select("exercise_id, kind, value").eq("client_id", clientId).in("exercise_id", exerciseIds),
    ]);
    for (const s of prevSets ?? []) {
      if (!s.exercise_id) continue;
      const cur = previous[s.exercise_id];
      if (cur && cur.session !== s.session_id) continue;
      (cur ?? (previous[s.exercise_id] = { session: s.session_id, sets: [] })).sets
        .push({ set_index: s.set_index, weight_kg: n(s.weight_kg), reps: s.reps, duration_seconds: s.duration_seconds, distance_m: s.distance_m });
    }
    for (const p of Object.values(previous)) p.sets.sort((a, b) => a.set_index - b.set_index);
    for (const r of prs ?? []) {
      const k = r.kind as "e1rm" | "max_weight" | "max_reps";
      if (k === "e1rm" || k === "max_weight" || k === "max_reps") (records[r.exercise_id] ??= {})[k] = Number(r.value);
    }
  }
  return {
    ok: true,
    pack: {
      version: 1, savedAt: new Date().toISOString(), clientId, program: assignment.workout_programs?.name ?? null,
      weekLabel: plan.weekLabel ?? t("training.editor.week", { n: plan.weekIndex + 1 }), days, previous, records,
    },
  };
}
