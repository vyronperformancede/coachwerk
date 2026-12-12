import "server-only";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { getProfile } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadHabits } from "@/server/daily";
import { addDays, isDone } from "@/lib/habits";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { toDisplay, type UnitSystem } from "@/lib/progress/series";
import { periodStart, weekStreak, weightChange, type SharePeriod, type ShareStat } from "@/lib/progress/share-card";

export interface ShareStats {
  /** Werte je Kennzahl; null = keine ausreichenden Daten (Kennzahl wird nicht angeboten) */
  values: Record<ShareStat, number | null>;
  weightUnit: "kg" | "lb";
  firstName: string | null;
  /** Link auf der Karte: Empfehlungslink (Selbst-Tracker) oder Startseite */
  link: string;
}

/**
 * Kennzahlen der angemeldeten Person für die Fortschrittskarte – immer serverseitig aus den
 * eigenen Daten berechnet (RLS), nie aus Werten, die der Browser mitschickt.
 */
export async function loadShareStats(opts: { clientId: string; orgId: string; personal: boolean; period: SharePeriod }): Promise<ShareStats> {
  const supabase = await createClient();
  const tz = await loadOrgTz(opts.orgId);
  const today = isoDateInTz(new Date(requestTime()), tz);
  const start = periodStart(today, opts.period);
  // Für die Trainingsserie bis zu 52 Wochen zurück, unabhängig vom gewählten Zeitraum
  const streakSince = periodStart(today, "52");
  const [{ data: settings }, { data: weightsBefore }, { data: weightsIn }, { data: sessions }, { data: activities }, habits, profile, code] = await Promise.all([
    supabase.from("client_nutrition_settings").select("hide_body_weight").eq("client_id", opts.clientId).maybeSingle(),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", opts.clientId).eq("metric_key", "weight")
      .lte("measured_on", start).order("measured_on", { ascending: false }).limit(1),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", opts.clientId).eq("metric_key", "weight")
      .gt("measured_on", start).lte("measured_on", today).order("measured_on").limit(2000),
    supabase.from("workout_sessions").select("finished_at").eq("client_id", opts.clientId).eq("status", "completed")
      .gte("finished_at", `${addDays(streakSince, -1)}T00:00:00Z`).order("finished_at").limit(5000),
    supabase.from("activities").select("performed_on").eq("client_id", opts.clientId).eq("status", "completed")
      .gte("performed_on", start).lte("performed_on", today).limit(5000),
    loadHabits(supabase, opts.clientId, today, { includePaused: true }),
    getProfile(),
    opts.personal ? supabase.rpc("my_referral_code").then((r) => r.data ?? null, () => null) : Promise.resolve(null),
  ]);

  const unitSystem = ((profile?.unit_system as UnitSystem) ?? "metric");
  const weightPoints = [...(weightsBefore ?? []), ...(weightsIn ?? [])].map((w) => ({ date: w.measured_on, value: Number(w.value) }));
  const rawWeight = settings?.hide_body_weight ? null : weightChange(weightPoints, start, today);
  const weight = rawWeight === null ? null : Math.round(toDisplay(rawWeight, "mass", unitSystem) * 10) / 10;

  const workoutDates = (sessions ?? []).filter((s) => s.finished_at).map((s) => isoDateInTz(new Date(s.finished_at!), tz));
  const workouts = workoutDates.filter((d) => d >= start && d <= today).length;
  const streak = weekStreak(workoutDates, today);

  let habitsDone = 0;
  for (const h of habits.habits) {
    for (const [date, value] of habits.logMaps.get(h.id) ?? []) {
      if (date >= start && date <= today && isDone(h, value)) habitsDone += 1;
    }
  }

  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    values: {
      weight: weight === 0 ? null : weight,
      workouts: workouts || null,
      weekStreak: streak >= 2 ? streak : null,
      habits: habitsDone || null,
      activities: (activities ?? []).length || null,
    },
    weightUnit: unitSystem === "imperial" ? "lb" : "kg",
    firstName: (profile?.full_name ?? "").trim().split(/\s+/)[0] || null,
    link: code ? `${base}/e/${code}` : base,
  };
}

