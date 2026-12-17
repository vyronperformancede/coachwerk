import "server-only";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { getProfile } from "@/server/auth";
import { getT } from "@/i18n/server";
import { loadOrgTz } from "@/server/calendar";
import { addDays } from "@/lib/habits";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { exerciseName } from "@/lib/exercise-name";
import { toDisplay, type UnitSystem } from "@/lib/progress/series";
import { weekStreak, weightChange } from "@/lib/progress/share-card";
import { cleanValues, weekEnd, type WeekBest, type WeekStat, type WeekValues } from "@/lib/progress/week-recap";

export interface WeekRecap extends WeekValues {
  monday: string;
  sunday: string;
  unitSystem: UnitSystem;
  firstName: string | null;
  /** Link im Abspann: Empfehlungslink (Selbst-Tracker) oder Startseite */
  link: string;
}

/** Heutiges Datum in der Zeitzone der Organisation. */
export async function recapToday(orgId: string): Promise<{ today: string; tz: string }> {
  const tz = await loadOrgTz(orgId);
  return { today: isoDateInTz(new Date(requestTime()), tz), tz };
}

type Sb = Awaited<ReturnType<typeof createClient>>;

/** Abgeschlossene Trainings der Woche (nur Zählung) – für den Hinweis auf der Startseite. */
export async function countWeekWorkouts(supabase: Sb, clientId: string, monday: string, tz: string): Promise<number> {
  const { data } = await supabase.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed")
    .gte("finished_at", `${addDays(monday, -1)}T00:00:00Z`).lt("finished_at", `${addDays(monday, 8)}T00:00:00Z`).limit(100);
  const sunday = weekEnd(monday);
  return (data ?? []).filter((s) => s.finished_at && (() => { const d = isoDateInTz(new Date(s.finished_at), tz); return d >= monday && d <= sunday; })()).length;
}

/**
 * Kennzahlen einer Woche (Mo–So, Zeitzone der Organisation) der angemeldeten Person – immer serverseitig
 * über RLS aus den eigenen Daten berechnet, nie aus Werten des Browsers. Vorwoche zum Vergleich.
 */
export async function loadWeekRecap(opts: { clientId: string; orgId: string; personal: boolean; monday: string }): Promise<WeekRecap> {
  const supabase = await createClient();
  const { clientId, monday } = opts;
  const tz = await loadOrgTz(opts.orgId);
  const sunday = weekEnd(monday);
  const prevMonday = addDays(monday, -7);
  const streakSince = addDays(monday, -7 * 52);
  const fromTs = `${addDays(prevMonday, -1)}T00:00:00Z`;
  const toTs = `${addDays(sunday, 2)}T00:00:00Z`;

  const [
    { data: sessions }, { data: activities }, { data: habitLogs }, { data: nutritionLogs }, { data: badges }, { data: prs },
    { data: settings }, { data: wBefore }, { data: wIn }, { data: streakRows }, profile, code,
  ] = await Promise.all([
    supabase.from("workout_sessions").select("id, started_at, finished_at, paused_seconds").eq("client_id", clientId).eq("status", "completed")
      .gte("finished_at", fromTs).lt("finished_at", toTs).limit(500),
    supabase.from("activities").select("performed_on, distance_km").eq("client_id", clientId).eq("status", "completed")
      .gte("performed_on", prevMonday).lte("performed_on", sunday).limit(1000),
    supabase.from("habit_logs").select("log_date, value, habits(kind, target_value)").eq("client_id", clientId)
      .gte("log_date", prevMonday).lte("log_date", sunday).limit(2000),
    supabase.from("nutrition_logs").select("log_date").eq("client_id", clientId).gte("log_date", prevMonday).lte("log_date", sunday).limit(3000),
    supabase.from("client_achievements").select("unlocked_at").eq("client_id", clientId).gte("unlocked_at", fromTs).lt("unlocked_at", toTs).limit(200),
    supabase.from("personal_records").select("exercise_id, kind, weight_kg, value, achieved_at, exercises(name_de, name_en, name_tr)").eq("client_id", clientId)
      .gte("achieved_at", fromTs).lt("achieved_at", toTs).limit(500),
    supabase.from("client_nutrition_settings").select("hide_body_weight").eq("client_id", clientId).maybeSingle(),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", clientId).eq("metric_key", "weight")
      .lte("measured_on", addDays(monday, -1)).order("measured_on", { ascending: false }).limit(1),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", clientId).eq("metric_key", "weight")
      .gte("measured_on", monday).lte("measured_on", sunday).order("measured_on").limit(100),
    supabase.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed")
      .gte("finished_at", `${streakSince}T00:00:00Z`).lt("finished_at", toTs).order("finished_at").limit(5000),
    getProfile(),
    opts.personal ? supabase.rpc("my_referral_code").then((r) => r.data ?? null, () => null) : Promise.resolve(null),
  ]);

  const day = (ts: string) => isoDateInTz(new Date(ts), tz);
  const inWeek = (d: string) => d >= monday && d <= sunday;
  const inPrev = (d: string) => d >= prevMonday && d < monday;

  const sess = (sessions ?? []).filter((s) => s.finished_at).map((s) => ({ ...s, d: day(s.finished_at!) }));
  const weekSessions = sess.filter((s) => inWeek(s.d));
  const prevSessions = sess.filter((s) => inPrev(s.d));
  const minutesOf = (list: typeof sess) => Math.round(list.reduce((sum, s) =>
    sum + Math.max(0, (new Date(s.finished_at!).getTime() - new Date(s.started_at).getTime()) / 1000 - (s.paused_seconds ?? 0)), 0) / 60);

  // Bewegtes Gewicht: Arbeitssätze der Trainings dieser und der Vorwoche
  const ids = [...weekSessions, ...prevSessions].map((s) => s.id);
  const { data: sets } = ids.length
    ? await supabase.from("workout_sets").select("session_id, weight_kg, reps, set_type").eq("client_id", clientId).eq("completed", true).in("session_id", ids).limit(10000)
    : { data: [] };
  const weekIds = new Set(weekSessions.map((s) => s.id));
  let volume = 0;
  let prevVolume = 0;
  for (const s of sets ?? []) {
    if (s.set_type === "warmup" || !s.weight_kg || !s.reps) continue;
    const v = Number(s.weight_kg) * s.reps;
    if (weekIds.has(s.session_id)) volume += v; else prevVolume += v;
  }

  const acts = activities ?? [];
  const weekActs = acts.filter((a) => a.performed_on && inWeek(a.performed_on));
  const prevActs = acts.filter((a) => a.performed_on && inPrev(a.performed_on));
  const km = (list: typeof acts) => Math.round(list.reduce((s, a) => s + Number(a.distance_km ?? 0), 0) * 10) / 10;

  type HabitLog = { log_date: string; value: number; habits: { kind: string; target_value: number | null } | null };
  const doneLogs = ((habitLogs ?? []) as unknown as HabitLog[]).filter((l) => l.habits && (l.habits.kind === "check" ? Number(l.value) > 0 : Number(l.value) >= Number(l.habits.target_value ?? 0)));
  const habitsWeek = doneLogs.filter((l) => inWeek(l.log_date)).length;
  const habitsPrev = doneLogs.filter((l) => inPrev(l.log_date)).length;

  const logDays = new Set((nutritionLogs ?? []).map((l) => l.log_date));
  const nutritionDays = [...logDays].filter(inWeek).length;
  const nutritionPrev = [...logDays].filter(inPrev).length;

  const badgeCount = (badges ?? []).filter((b) => inWeek(day(b.unlocked_at))).length;

  const unitSystem = (profile?.unit_system as UnitSystem) ?? "metric";
  type PrRow = { exercise_id: string; kind: string; weight_kg: number | null; value: number; achieved_at: string; exercises: { name_de: string; name_en: string | null; name_tr: string | null } | null };
  const weekPrs = ((prs ?? []) as unknown as PrRow[]).filter((r) => inWeek(day(r.achieved_at)));
  const records = new Set(weekPrs.map((r) => r.exercise_id)).size;
  const top = weekPrs.filter((r) => r.kind === "max_weight" && r.exercises).sort((a, b) => Number(b.value) - Number(a.value))[0];
  const { locale } = await getT();
  const best: WeekBest | null = top
    ? { name: exerciseName(top.exercises, locale), weight: Math.round(toDisplay(Number(top.weight_kg ?? top.value), "mass", unitSystem) * 10) / 10 }
    : null;

  const weightPoints = [...(wBefore ?? []), ...(wIn ?? [])].map((w) => ({ date: w.measured_on, value: Math.round(toDisplay(Number(w.value), "mass", unitSystem) * 10) / 10 }));
  const weight = settings?.hide_body_weight ? null : weightChange(weightPoints, monday, sunday);

  const streakDates = (streakRows ?? []).filter((s) => s.finished_at).map((s) => day(s.finished_at!)).filter((d) => d <= sunday);
  const streak = weekSessions.length ? weekStreak(streakDates, sunday) : 0;

  const values = cleanValues({
    workouts: weekSessions.length, minutes: minutesOf(weekSessions), volume_kg: Math.round(volume), records,
    activities: weekActs.length, activity_km: km(weekActs), habits: habitsWeek, nutrition_days: nutritionDays,
    badges: badgeCount, streak, weight,
  });
  const previous: Partial<Record<WeekStat, number | null>> = {
    workouts: prevSessions.length, minutes: minutesOf(prevSessions), volume_kg: Math.round(prevVolume),
    activities: prevActs.length, activity_km: km(prevActs), habits: habitsPrev, nutrition_days: nutritionPrev,
  };

  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    monday, sunday, values, previous, best, unitSystem,
    firstName: (profile?.full_name ?? "").trim().split(/\s+/)[0] || null,
    link: code ? `${base}/e/${code}` : base,
  };
}
