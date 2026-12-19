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

const LABELS = ["today", "kcalLeft", "kcalOver", "protein", "training", "rest", "noTraining", "recovery", "green", "yellow", "red", "habits", "open", "siriKcal", "siriNoData", "rest_timer", "interval", "fasting", "workout", "watchStrength", "watchRun", "watchEnd"] as const;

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

  const [settingsRes, plan, habits, recovery] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_calories").eq("client_id", me.id).maybeSingle(),
    loadTodayPlan(me.id, today).catch(() => null),
    loadHabits(supabase, me.id, today, { includePaused: false }).catch(() => null),
    loadRecoveryState(me.id, today).catch(() => null),
  ]);
  let kcalLeft: number | null = null, kcalTarget: number | null = null, proteinLeft: number | null = null;
  if (features.has("nutrition") && !settingsRes.data?.hide_calories) {
    const { goals, eaten } = await loadDayGoalsAndEaten(me.id, today);
    if (goals.kcal) { kcalTarget = Math.round(goals.kcal); kcalLeft = Math.round(goals.kcal - eaten.kcal); }
    if (goals.protein_g) proteinLeft = Math.max(0, Math.round(goals.protein_g - eaten.protein_g));
  }
  const day = plan?.todayDay ?? null;
  const training = !plan?.assignment ? null : !day || day.is_rest ? t("healthSync.widget.rest") : day.name || t("healthSync.widget.training");
  const due = habits ? habits.habits.filter((h) => isDueOn(h, today)) : [];
  const done = habits ? due.filter((h) => isDone(h, habits.logMaps.get(h.id)?.get(today))).length : 0;
  const labels = Object.fromEntries(LABELS.map((k) => [k, t(`healthSync.widget.${k}`)]));
  return {
    v: 1, updated: Date.now(), kcalLeft, kcalTarget, proteinLeft, training,
    recovery: recovery?.result.light ?? null,
    habitsDone: due.length ? done : null, habitsTotal: due.length || null,
    labels,
  };
}
