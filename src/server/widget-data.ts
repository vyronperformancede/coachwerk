"use server";

import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getProfile } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { loadDayGoalsAndEaten } from "@/server/menu-scan";
import { loadTodayPlan } from "@/server/training";
import { loadHabits } from "@/server/daily";
import { loadRecoveryState } from "@/server/recovery";
import { isDone, isDueOn } from "@/lib/habits";
import { isoDateInTz } from "@/lib/training-schedule";
import type { WidgetData } from "@/lib/native/a1";
import { generateWidgetToken } from "@/lib/native/widget-token";

const LABELS = ["today", "kcalLeft", "kcalOver", "protein", "training", "rest", "noTraining", "recovery", "green", "yellow", "red", "habits", "open", "siriKcal", "siriNoData", "rest_timer", "interval", "fasting", "workout", "watchStrength", "watchRun", "watchEnd", "water", "carbs", "fat", "proteinShort", "macros", "start", "sleep", "rhr", "hrv", "weight", "fastingFor", "noHabits", "allDone", "goal"] as const;

/**
 * Kurzfassung des Tages für die Widgets der iPhone-App (Kalorien übrig, Training, Erholungsampel, Gewohnheiten).
 * Ohne Umleitung: Wer nicht als Kunde angemeldet ist, bekommt null. Ausgeblendete Kalorien bleiben ausgeblendet.
 */
export async function loadWidgetDataAction(): Promise<WidgetData | null> {
  const profile = await getProfile().catch(() => null);
  const membership = profile ? await getActiveMembership("client").catch(() => null) : null;
  if (!profile || !membership) return null;
  const supabase = await createClient();
  const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", profile.id).maybeSingle();
  if (!me) return null;
  const { t } = await getT();
  const tz = await loadOrgTz(membership.organizationId);
  const today = isoDateInTz(new Date(), tz);
  const features = await loadOrgFeatures(membership.organizationId);

  const weekAgo = isoDateInTz(new Date(Date.now() - 9 * 86_400_000), tz);
  const [settingsRes, plan, habits, recovery, waterRes, fastingRes, weightRes] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories").eq("client_id", me.id).maybeSingle(),
    loadTodayPlan(me.id, today).catch(() => null),
    loadHabits(supabase, me.id, today, { includePaused: false }).catch(() => null),
    loadRecoveryState(me.id, today).catch(() => null),
    supabase.from("water_logs").select("ml").eq("client_id", me.id).eq("log_date", today).maybeSingle(),
    supabase.from("fasting_sessions").select("started_at, target_hours").eq("client_id", me.id).is("ended_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", me.id).eq("metric_key", "weight").gte("measured_on", weekAgo)
      .order("measured_on", { ascending: false }).limit(20),
  ]);
  let kcalLeft: number | null = null, kcalTarget: number | null = null, proteinLeft: number | null = null;
  let macros: WidgetData["macros"] = null, waterTarget: number | null = null;
  if (features.has("nutrition")) {
    const { goals, eaten, waterTarget: wt } = await loadDayGoalsAndEaten(me.id, today);
    waterTarget = wt ?? null;
    if (!settingsRes.data?.hide_calories) {
      if (goals.kcal) { kcalTarget = Math.round(goals.kcal); kcalLeft = Math.round(goals.kcal - eaten.kcal); }
      if (goals.protein_g) proteinLeft = Math.max(0, Math.round(goals.protein_g - eaten.protein_g));
      const pair = (e: number, g: number | null | undefined): [number, number | null] => [Math.round(e), g ? Math.round(g) : null];
      macros = { p: pair(eaten.protein_g, goals.protein_g), c: pair(eaten.carbs_g, goals.carbs_g), f: pair(eaten.fat_g, goals.fat_g) };
    }
  }
  const day = plan?.todayDay ?? null;
  const training = !plan?.assignment ? null : !day || day.is_rest ? t("healthSync.widget.rest") : day.name || t("healthSync.widget.training");
  const exerciseCount = day && !day.is_rest ? day.exercises.length : 0;
  const due = habits ? habits.habits.filter((h) => isDueOn(h, today)) : [];
  const doneOf = (h: (typeof due)[number]) => isDone(h, habits?.logMaps.get(h.id)?.get(today));
  const done = due.filter(doneOf).length;
  const labels = Object.fromEntries(LABELS.map((k) => [k, t(`healthSync.widget.${k}`)]));
  const rt = recovery?.today ?? null;
  const weights = (weightRes.data ?? []).map((r) => ({ d: r.measured_on as string, kg: Number(r.value) })).filter((r) => Number.isFinite(r.kg));
  const latest = weights[0] ?? null;
  const older = weights.length > 1 ? weights[weights.length - 1] : null;
  const fasting = fastingRes.data ? { start: Date.parse(fastingRes.data.started_at), hours: Number(fastingRes.data.target_hours) } : null;
  return {
    v: 1, updated: Date.now(), date: today, owner: me.id, kcalLeft, kcalTarget, proteinLeft, training,
    trainingDetail: exerciseCount ? t("healthSync.widget.exercises", { n: exerciseCount }) : null,
    recovery: recovery?.result.light ?? null,
    recoveryDetail: rt ? { sleep: rt.sleep_minutes, rhr: rt.resting_hr, hrv: rt.hrv_ms } : null,
    habitsDone: due.length ? done : null, habitsTotal: due.length || null,
    habits: due.length ? due.slice(0, 6).map((h) => ({ id: h.id, t: h.title.slice(0, 40), done: doneOf(h) })) : null,
    macros,
    water: features.has("nutrition") ? { ml: waterRes.data?.ml ?? 0, target: waterTarget } : null,
    fasting: fasting && Number.isFinite(fasting.start) ? fasting : null,
    weight: latest ? { kg: Math.round(latest.kg * 10) / 10, delta: older && older.d !== latest.d ? Math.round((latest.kg - older.kg) * 10) / 10 : null } : null,
    labels,
  };
}

/**
 * Persönlicher Widget-Schlüssel für Knöpfe im Widget (Wasser +250 ml, Gewohnheit abhaken). Ersetzt einen alten.
 * Nur der Hash liegt in der Datenbank; der Schlüssel selbst geht nur an die App (Schlüsselbund des iPhones).
 */
export async function createWidgetTokenAction(): Promise<{ token: string; owner: string } | null> {
  const profile = await getProfile().catch(() => null);
  const membership = profile ? await getActiveMembership("client").catch(() => null) : null;
  if (!profile || !membership) return null;
  const supabase = await createClient();
  const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", profile.id).maybeSingle();
  if (!me) return null;
  const { token, hash } = generateWidgetToken();
  const { data: ok } = await supabase.rpc("set_widget_token", { p_client: me.id, p_hash: hash });
  return ok ? { token, owner: me.id } : null;
}
