"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requirePermission } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { EFFORT_DISTANCES, EFFORT_KEYS, manualBestEfforts, parseDuration, RACE_KEYS, type EffortKey } from "@/lib/running/pace";
import { addDays, generatePlan, LEVELS, RUN_KINDS } from "@/lib/running/plans";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function revalidateRunning(clientId: string) {
  revalidatePath("/kunde/laufen", "layout");
  revalidatePath("/kunde/aktivitaeten");
  revalidatePath("/kunde");
  revalidatePath(`/app/kunden/${clientId}/laufen`, "layout");
  revalidatePath(`/app/kunden/${clientId}`);
}

const latLng = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);
const runSchema = z.object({
  type: z.enum(["running", "treadmill"]),
  date: isoDate,
  durationS: z.number().int().min(60).max(86400),
  distanceKm: z.number().min(0.1).max(1000),
  avgHr: z.number().int().min(30).max(250).nullable(),
  maxHr: z.number().int().min(30).max(250).nullable(),
  elevationGainM: z.number().int().min(0).max(20000).nullable(),
  rpe: z.number().int().min(1).max(10).nullable(),
  kind: z.enum(RUN_KINDS).nullable(),
  notes: z.string().trim().max(2000),
  planSession: z.string().regex(/^\d{1,2}-\d$/).nullable(),
  gpx: z.object({
    track: z.array(latLng).min(2).max(3000),
    profile: z.array(z.tuple([z.number().min(0).max(1000), z.number().min(-500).max(9000)])).max(300),
    splits: z.array(z.object({ d: z.number().int().min(1).max(1000), s: z.number().int().min(1).max(86400), e: z.number().int().min(-3000).max(3000).nullable() })).max(200),
    bestEfforts: z.partialRecord(z.enum(EFFORT_KEYS as [EffortKey, ...EffortKey[]]), z.number().int().min(60).max(86400)),
    trimM: z.union([z.literal(0), z.literal(200), z.literal(500)]),
  }).nullable(),
});
export type RunInput = z.infer<typeof runSchema>;

/** Lauf speichern (nur der Kunde selbst). Mit GPX zusätzlich Strecke, Höhenprofil und Splits. */
export async function saveRunAction(input: RunInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { user, clientId, membership } = await requireClient();
  const parsed = runSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const p = parsed.data;
  const today = isoDateInTz(new Date(requestTime()));
  if (p.date > addDays(today, 1)) return { ok: false, error: "errors.validation" };
  if (p.avgHr !== null && p.maxHr !== null && p.maxHr < p.avgHr) return { ok: false, error: "errors.validation" };
  // Plausibilität: schneller als 2:00 min/km ist kein Lauf
  if (p.durationS / p.distanceKm < 120) return { ok: false, error: "running.errors.tooFast" };
  const supabase = await createClient();

  let planId: string | null = null;
  if (p.planSession) {
    const { data: plan } = await supabase.from("running_plans").select("id, race, level, race_date, days, long_day").eq("client_id", clientId).maybeSingle();
    const sessions = plan ? generatePlan({ race: plan.race as never, level: plan.level as never, raceDate: plan.race_date, days: plan.days.map(Number), longDay: plan.long_day }) : [];
    if (!plan || !sessions.some((s) => s.key === p.planSession)) return { ok: false, error: "errors.validation" };
    planId = plan.id;
  }

  const distanceM = p.distanceKm * 1000;
  let bestEfforts: Partial<Record<EffortKey, number>>;
  if (p.gpx) {
    bestEfforts = {};
    for (const [k, v] of Object.entries(p.gpx.bestEfforts) as [EffortKey, number][]) {
      // Abschnitt muss in die Strecke passen und plausibel sein
      if (EFFORT_DISTANCES[k] <= distanceM + 50 && v / (EFFORT_DISTANCES[k] / 1000) >= 120) bestEfforts[k] = v;
    }
  } else {
    bestEfforts = manualBestEfforts(distanceM, p.durationS);
  }

  const id = randomUUID();
  const { error } = await supabase.from("activities").insert({
    id, organization_id: membership.organizationId, client_id: clientId, activity_type: p.type, status: "completed", created_by: user.id,
    performed_on: p.date, duration_s: p.durationS, duration_min: Math.max(0.1, Math.round(p.durationS / 6) / 10),
    distance_km: Math.round(p.distanceKm * 100) / 100, avg_heart_rate: p.avgHr, max_heart_rate: p.maxHr, elevation_gain_m: p.elevationGainM,
    rpe: p.rpe, run_kind: p.kind, notes: p.notes || null, best_efforts: bestEfforts, source: p.gpx ? "gpx" : "manual",
    running_plan_id: planId, plan_session: planId ? p.planSession : null,
  });
  if (error) return { ok: false, error: "errors.generic" };
  if (p.gpx && p.type === "running") {
    const { error: trackError } = await supabase.from("activity_tracks").insert({
      activity_id: id, organization_id: membership.organizationId, client_id: clientId,
      track: p.gpx.track, profile: p.gpx.profile, splits: p.gpx.splits, privacy_trim_m: p.gpx.trimM,
    });
    if (trackError) {
      await supabase.from("activities").delete().eq("id", id);
      return { ok: false, error: "errors.generic" };
    }
  }
  revalidateRunning(clientId);
  return { ok: true, id };
}

export async function deleteRunAction(form: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("activities").delete().eq("id", id).eq("client_id", clientId).is("planned_by", null);
  revalidateRunning(clientId);
}

const planSchema = z.object({
  clientId: z.union([z.literal(""), uuid]),
  race: z.enum(RACE_KEYS as [string, ...string[]]),
  level: z.enum(LEVELS as [string, ...string[]]),
  raceDate: isoDate,
  raceName: z.string().trim().max(80),
  days: z.array(z.coerce.number().int().min(1).max(7)).min(3).max(5),
  longDay: z.coerce.number().int().min(1).max(7),
  goalTime: z.string().trim().max(12),
});

/**
 * Laufplan anlegen oder ändern. Ohne clientId für sich selbst (Kunde/Selbst-Tracker), mit clientId als Coach
 * (Recht training.manage; RLS prüft zusätzlich die Zuordnung).
 */
export async function saveRunningPlanAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = planSchema.safeParse({
    clientId: form.get("clientId") ?? "", race: form.get("race"), level: form.get("level"), raceDate: form.get("raceDate"),
    raceName: form.get("raceName") ?? "", days: form.getAll("days"), longDay: form.get("longDay"), goalTime: form.get("goalTime") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const p = parsed.data;
  const days = [...new Set(p.days)].sort((a, b) => a - b);
  if (days.length < 3) return { error: "running.errors.days" };
  if (!days.includes(p.longDay)) return { error: "running.errors.longDay" };
  const goal = p.goalTime ? parseDuration(p.goalTime) : null;
  if (p.goalTime && (goal === null || goal < 600 || goal > 36000)) return { error: "running.errors.goalTime" };
  const today = isoDateInTz(new Date(requestTime()));
  if (p.raceDate < addDays(today, 7) || p.raceDate > addDays(today, 400)) return { error: "running.errors.raceDate" };

  let userId: string, clientId: string, orgId: string;
  if (p.clientId) {
    const { user } = await requirePermission("training.manage");
    const supabase = await createClient();
    const { data } = await supabase.from("clients").select("id, organization_id").eq("id", p.clientId).maybeSingle();
    if (!data) return { error: "errors.forbidden" };
    userId = user.id; clientId = data.id; orgId = data.organization_id;
  } else {
    const ctx = await requireClient();
    userId = ctx.user.id; clientId = ctx.clientId; orgId = ctx.membership.organizationId;
  }
  const supabase = await createClient();
  const values = {
    race: p.race, level: p.level, race_date: p.raceDate, race_name: p.raceName || null, days, long_day: p.longDay, goal_time_s: goal,
  };
  const { data: existing } = await supabase.from("running_plans").select("id").eq("client_id", clientId).maybeSingle();
  const { error } = existing
    ? await supabase.from("running_plans").update(values).eq("id", existing.id)
    : await supabase.from("running_plans").insert({ id: randomUUID(), organization_id: orgId, client_id: clientId, created_by: userId, ...values });
  if (error) return { error: "errors.forbidden" };
  revalidateRunning(clientId);
  redirect(p.clientId ? `/app/kunden/${clientId}/laufen` : "/kunde/laufen");
}

export async function deleteRunningPlanAction(form: FormData) {
  const clientIdField = String(form.get("clientId") ?? "");
  let clientId: string;
  if (clientIdField) {
    await requirePermission("training.manage");
    clientId = uuid.parse(clientIdField);
  } else {
    clientId = (await requireClient()).clientId;
  }
  const supabase = await createClient();
  await supabase.from("running_plans").delete().eq("client_id", clientId);
  revalidateRunning(clientId);
}
