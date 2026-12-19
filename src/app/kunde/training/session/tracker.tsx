"use client";

import { a1Safe } from "@/lib/native/a1";
import { useLiveActivity } from "@/components/native/use-live-activity";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bandage, Check, Disc3, Flame, Gauge, ExternalLink, Info, Pause, PersonStanding, Play, Plus, Repeat, ScanEye, SkipForward, Timer, TimerReset, Trash2, Trophy, Undo2, Video, WifiOff, Workflow } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconAction } from "@/components/ui/icon-action";
import { Alert } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { ExercisePicker, type PickerHit } from "@/components/training/exercise-picker";
import { deleteEmptyUnstartedSessions, deleteLocalSession, getLocalSession, putLocalSession } from "@/lib/offline/workout-store";
import { muscleImageUrl } from "@/lib/training/muscle-images";
import {
  activeSeconds, applyRecords, formatDuration, hasActivity, recordsBroken, sessionStats, startClock,
  type KnownRecords, type TrackerCircuit, type TrackerExercise, type TrackerSet, type TrackerState,
} from "@/lib/workout/tracker-model";
import { circuitSummary, circuitTitle, nextCircuitKey, resultText, type CircuitConfig, type CircuitResult, type CircuitRun } from "@/lib/workout/circuit";
import { CircuitRunner, type CircuitMark } from "@/components/training/circuit-runner";
import { CircuitCreator } from "@/components/training/circuit-creator";
import { IntervalTimer } from "@/components/training/interval-timer";
import { PlateCalculator } from "@/components/training/plate-calculator";
import { WarmupCalculator } from "@/components/gym-tools/warmup-calculator";
import { MachineSettingRow, type MachineSetting } from "@/components/gym-tools/machine-setting";
import type { WarmupSet } from "@/lib/workout/warmup";
import { FormCheck } from "@/components/training/form-check";
import { movementForSlug } from "@/lib/formcheck/movements";
import { SwapSheet, type SwapVideo } from "@/components/training/swap-sheet";
import { ToolDialog } from "@/components/training/tool-dialog";
import { exerciseInfoAction, exerciseSwapSuggestionsAction, searchExercisesForClientAction } from "../actions";
import { ExerciseInfoDialog } from "@/components/training/exercise-info-dialog";
import { syncSession } from "../sync";
import { GHOST_WEEKS, ghostScore, type GhostWeeks } from "@/lib/workout/modes";
import { adjustWeight, dayForm } from "@/lib/compass/training";

/** Gespeicherter Titel „Freies Training“ in einer der UI-Sprachen: in der aktuellen Sprache anzeigen. */
const FREE_WORKOUT_TITLES = new Set(["Freies Training", "Free workout", "Serbest antrenman"]);

const GHOST_KEY = "cw-ghost-weeks";

export type PreviousPerformance = Record<string, { session: string; sets: { set_index: number; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null }[] }>;

const DEFAULT_REST = 90;
const SYNC_DELAY = 1500;

const emptySet = (prev?: TrackerSet): TrackerSet => ({
  id: crypto.randomUUID(), set_type: prev?.set_type === "warmup" ? "work" : (prev?.set_type ?? "work"),
  weight_kg: prev?.weight_kg ?? null, reps: prev?.reps ?? null, rpe: null, rir: null,
  duration_seconds: prev?.duration_seconds ?? null, distance_m: prev?.distance_m ?? null, completed: false, completed_at: null,
});

const DEFAULT_PATHS = { home: "/kunde/training", session: "/kunde/training/session" };

export function WorkoutTracker({ sessionId, serverState, template, previous, records, videos: initialVideos, notice, ghosts = {}, warnings = {}, machines = {}, paths = DEFAULT_PATHS }: {
  /** Ziele für Zurück/Fertig und die eigene Adresse (Offline-Trainer nutzt /offline/training) */
  paths?: { home: string; session: string };
  sessionId: string | null;
  /** Hinweis oben (z. B. „Gewichte um 10 % reduziert“), wird nicht mit dem Training gespeichert */
  notice?: string;
  serverState: TrackerState | null;
  template: Omit<TrackerState, "id" | "started_at" | "updatedAt"> | null;
  previous: PreviousPerformance;
  /** „Gegen mein früheres Ich“: letzte Leistung vor 4/8/12 Wochen je Übung */
  ghosts?: Partial<Record<GhostWeeks, PreviousPerformance>>;
  records: KnownRecords;
  /** Reha-Modus/Muskelkater: Hinweistext je Übung (exercise_id) */
  warnings?: Record<string, string>;
  /** Geräte-Gedächtnis: gemerkte Einstellungen je Übung */
  machines?: Record<string, MachineSetting[]>;
  /** Technik-Videos je Übung (eigenes Video der Organisation oder hinterlegter Link) */
  videos: Record<string, SwapVideo>;
}) {
  const { t, locale } = useT();
  const [musclesOpen, setMusclesOpen] = useState<string | null>(null);
  const router = useRouter();
  const [state, setState] = useState<TrackerState | null>(null);
  const [missing, setMissing] = useState(false);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [known, setKnown] = useState<KnownRecords>(records);
  const [prFlash, setPrFlash] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "replace"; key: string } | null>(null);
  const [confirm, setConfirm] = useState<"finish" | "abandon" | null>(null);
  const [removeKey, setRemoveKey] = useState<string | null>(null);
  const [videos, setVideos] = useState<Record<string, SwapVideo>>(initialVideos);
  const [videoOpen, setVideoOpen] = useState<string | null>(null);
  const [ghostWeeks, setGhostWeeks] = useState<GhostWeeks | null>(null);
  // Tagesform-Autopilot: pro Übung einmal anbieten (übernommen oder abgelehnt)
  const [formDone, setFormDone] = useState<Record<string, "applied" | "dismissed">>({});
  useEffect(() => {
    // Auswahl bleibt auf dem Gerät (die URL wird nach dem Start ersetzt)
    const v = Number(window.localStorage.getItem(GHOST_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalig aus localStorage lesen
    if ((GHOST_WEEKS as readonly number[]).includes(v)) setGhostWeeks(v as GhostWeeks);
  }, []);
  const pickGhost = (w: GhostWeeks | null) => {
    setGhostWeeks(w);
    if (w) window.localStorage.setItem(GHOST_KEY, String(w));
    else window.localStorage.removeItem(GHOST_KEY);
  };
  const compareTo: PreviousPerformance = ghostWeeks ? (ghosts[ghostWeeks] ?? {}) : previous;
  const [swapKey, setSwapKey] = useState<string | null>(null);
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [tool, setTool] = useState<"timer" | { plates: string } | null>(null);
  const [warmKey, setWarmKey] = useState<string | null>(null);
  const [formKey, setFormKey] = useState<string | null>(null);
  const [circuitOpen, setCircuitOpen] = useState<string | null>(null);
  const [creatingCircuit, setCreatingCircuit] = useState(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const immediateRef = useRef(false);
  const lastPersisted = useRef(0);

  // Initialisierung: lokaler Stand (offline) vs. Serverstand – der neuere gewinnt
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (sessionId) {
        const local = await getLocalSession(sessionId);
        const pick = local && (!serverState || local.updatedAt >= serverState.updatedAt) ? local : serverState;
        if (cancelled) return;
        if (pick) setState(pick); else setMissing(true);
        return;
      }
      if (!template) { setMissing(true); return; }
      const id = crypto.randomUUID();
      const ts = Date.now();
      const fresh: TrackerState = { ...template, id, started_at: new Date(ts).toISOString(), updatedAt: ts };
      if (fresh.not_started) await deleteEmptyUnstartedSessions();
      await putLocalSession(fresh);
      if (cancelled) return;
      window.history.replaceState(null, "", `${paths.session}?id=${id}`);
      immediateRef.current = true;
      setState(fresh);
    })();
    return () => { cancelled = true; };
    // Nur beim ersten Rendern
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); clearInterval(tick); };
  }, []);

  const scheduleSync = useCallback((s: TrackerState, immediate = false) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    const run = async () => {
      setSyncing(true);
      const ok = await syncSession(s);
      setSyncing(false);
      if (ok) {
        setState((prev) => prev && prev.id === s.id && prev.updatedAt <= s.updatedAt
          ? { ...prev, syncedAt: s.updatedAt, deletedSetIds: prev.deletedSetIds.filter((id) => !s.deletedSetIds.includes(id)) }
          : prev);
      }
    };
    if (immediate) run(); else syncTimer.current = setTimeout(run, SYNC_DELAY);
  }, []);

  // Bei Wiederverbindung ausstehende Änderungen übertragen
  useEffect(() => {
    if (online && state && !state.not_started && (state.syncedAt === null || state.updatedAt > state.syncedAt)) scheduleSync(state, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Pausen-Timer abgelaufen → Vibration (falls unterstützt)
  useEffect(() => {
    if (!restEnd) return;
    const id = setTimeout(() => {
      setRestEnd(null);
      if ("vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
      void a1Safe((p) => p.haptic({ style: "success" }));
    }, Math.max(0, restEnd - Date.now()));
    return () => clearTimeout(id);
  }, [restEnd]);
  // iPhone-App: Satzpause als Live-Aktivität (Sperrbildschirm, Dynamic Island)
  useLiveActivity(restEnd ? { kind: "rest", title: state?.title || t("healthSync.widget.workout"), label: t("healthSync.widget.rest_timer"), endsAt: restEnd } : null);

  const mutate = useCallback((fn: (s: TrackerState) => TrackerState, opts?: { immediate?: boolean }) => {
    if (opts?.immediate) immediateRef.current = true;
    setState((prev) => {
      if (!prev) return prev;
      let next = fn(prev);
      // Freies Training: erster abgehakter Satz bzw. gestarteter Zirkel startet die Zeit
      if (next.not_started && hasActivity(next)) {
        next = startClock(next);
        immediateRef.current = true;
      }
      return { ...next, updatedAt: Date.now() };
    });
  }, []);

  // Jede lokale Änderung sofort in IndexedDB sichern und (verzögert) synchronisieren
  useEffect(() => {
    if (!state || state.updatedAt <= lastPersisted.current) return;
    lastPersisted.current = state.updatedAt;
    if (state.syncedAt !== null && state.updatedAt <= state.syncedAt) return;
    putLocalSession(state);
    // Noch nicht gestartetes freies Training bleibt bis zum Start nur auf dem Gerät
    if (state.not_started) return;
    scheduleSync(state, immediateRef.current);
    immediateRef.current = false;
  }, [state, scheduleSync]);

  const updateEx = (key: string, fn: (e: TrackerExercise) => TrackerExercise) =>
    mutate((s) => ({ ...s, exercises: s.exercises.map((e) => (e.key === key ? fn(e) : e)) }));

  const updateSet = (exKey: string, setId: string, patch: Partial<TrackerSet>) =>
    updateEx(exKey, (e) => ({ ...e, sets: e.sets.map((x) => (x.id === setId ? { ...x, ...patch } : x)) }));

  const toggleDone = (ex: TrackerExercise, set: TrackerSet) => {
    const done = !set.completed;
    const updated = { ...set, completed: done, completed_at: done ? new Date().toISOString() : null };
    updateSet(ex.key, set.id, { completed: done, completed_at: updated.completed_at });
    if (done) {
      if (ex.exercise_id) {
        const broken = recordsBroken(updated, known[ex.exercise_id]);
        if (broken.length && (known[ex.exercise_id] || broken.includes("e1rm"))) setPrFlash(ex.key + set.id);
        setKnown((k) => applyRecords(k, ex.exercise_id!, updated));
      }
      if (set.set_type !== "warmup") setRestEnd(Date.now() + (ex.rest_seconds ?? DEFAULT_REST) * 1000);
    }
  };

  /** Übung samt Sätzen entfernen; bereits übertragene Sätze werden beim nächsten Sync serverseitig gelöscht. */
  const removeExercise = (key: string) => {
    mutate((st) => {
      const target = st.exercises.find((e) => e.key === key);
      if (!target) return st;
      return {
        ...st,
        deletedSetIds: [...st.deletedSetIds, ...target.sets.map((x) => x.id)],
        exercises: st.exercises.filter((e) => e.key !== key),
      };
    });
    setRemoveKey(null);
    setMusclesOpen((k) => (k === key ? null : k));
  };

  /** Zirkel-Ablauf speichern und abgeschlossene Runden als Sätze abhaken (ein Satz je Runde). */
  const commitCircuit = (key: string, run: CircuitRun | null, marks: CircuitMark[], result: CircuitResult | null) => {
    mutate((st) => {
      const members = st.exercises.filter((e) => e.group_key === key && !e.skipped);
      const at = new Date().toISOString();
      const exercises = st.exercises.map((e) => {
        const idx = members.indexOf(e);
        const mine = idx < 0 ? [] : marks.filter((m) => m.ex === idx);
        if (!mine.length) return e;
        let sets = [...e.sets];
        for (const m of mine) {
          const work = sets.filter((x) => x.set_type !== "warmup");
          while (work.length <= m.round && sets.length < 30) {
            const added = emptySet(work.at(-1) ?? sets.at(-1));
            sets = [...sets, added];
            work.push(added);
          }
          const target = work[m.round];
          if (!target) continue;
          sets = sets.map((x) => (x.id === target.id
            ? { ...x, completed: true, completed_at: x.completed_at ?? at, duration_seconds: x.duration_seconds ?? e.work_seconds ?? null }
            : x));
        }
        return { ...e, sets };
      });
      const circuits = (st.circuits ?? []).map((c) => (c.key === key
        ? { ...c, run, result: run === null ? null : (result ?? c.result) }
        : c));
      return { ...st, exercises, circuits };
    }, { immediate: !!result });
  };

  /** Zirkel aus Übungen des laufenden Trainings bilden: ein Satz je Runde, Arbeitszeit optional. */
  const createCircuit = (config: Omit<CircuitConfig, "key">, keys: string[], workSeconds: number | null) => {
    mutate((st) => {
      const key = nextCircuitKey([...(st.circuits ?? []).map((c) => c.key), ...st.exercises.map((e) => e.group_key).filter(Boolean)]);
      const rounds = config.mode === "amrap" ? 1 : config.rounds;
      const deleted: string[] = [];
      const exercises = st.exercises.map((e) => {
        if (!keys.includes(e.key)) return e;
        const done = e.sets.filter((x) => x.completed);
        const open = e.sets.filter((x) => !x.completed && x.set_type !== "warmup");
        let sets = [...done, ...open].slice(0, Math.max(rounds, done.length));
        while (sets.length < rounds) sets = [...sets, emptySet(sets.at(-1) ?? e.sets.at(-1))];
        deleted.push(...e.sets.filter((x) => !sets.includes(x)).map((x) => x.id));
        const timeOnly = !e.measure.includes("reps");
        return { ...e, group_key: key, sets, work_seconds: workSeconds ?? (timeOnly ? (e.sets.find((x) => x.duration_seconds)?.duration_seconds ?? null) : null) };
      });
      const circuit: TrackerCircuit = { ...config, key, run: null, result: null };
      return { ...st, exercises, deletedSetIds: [...st.deletedSetIds, ...deleted], circuits: [...(st.circuits ?? []), circuit] };
    });
    setCreatingCircuit(false);
  };

  const dissolveCircuit = (key: string) => {
    mutate((st) => ({
      ...st,
      circuits: (st.circuits ?? []).filter((c) => c.key !== key),
      exercises: st.exercises.map((e) => (e.group_key === key ? { ...e, group_key: "", work_seconds: null } : e)),
    }));
    setCircuitOpen(null);
  };

  if (missing) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert tone="warning">{t("errors.notFound")}</Alert>
        <Link href={paths.home} className={buttonClasses("secondary")}>{t("common.back")}</Link>
      </div>
    );
  }
  if (!state) return <p className="p-6 text-center text-fg-3">{t("common.loading")}</p>;

  const stats = sessionStats(state);
  const duration = activeSeconds(state, now);
  const finished = state.status === "completed" || state.status === "abandoned";
  const pendingSync = state.syncedAt === null || state.updatedAt > state.syncedAt;
  const restLeft = restEnd ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;

  if (finished) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-2xl font-semibold">{t("workout.summary")}</h1>
        <Card className="grid grid-cols-2 gap-4 p-4 text-center sm:grid-cols-4">
          <Stat label={t("workout.duration")} value={formatDuration(duration)} />
          <Stat label={t("workout.totalSets")} value={stats.sets} />
          <Stat label={t("workout.totalReps")} value={stats.reps} />
          <Stat label={t("workout.volume")} value={`${stats.volume} kg`} />
        </Card>
        {(state.circuits ?? []).filter((c) => c.result).map((c) => (
          <Card key={c.key} className="p-4 text-sm" data-testid="circuit-summary">
            <p className="font-medium text-gold">{circuitTitle(t as never, c)}</p>
            <p className="mt-1">{resultText(t as never, c.result!, c.rounds)}</p>
          </Card>
        ))}
        {pendingSync && <Alert tone="warning">{t("workout.offline")}</Alert>}
        <div className="flex gap-2">
          <Link href={paths.home} className={buttonClasses("primary")}>{t("workout.title")}</Link>
          {state.status === "completed" && !pendingSync && <Link href={`/kunde/training/verlauf/${state.id}`} className={buttonClasses("secondary")}>{t("workout.history")}</Link>}
        </div>
      </div>
    );
  }

  const paused = state.status === "paused";
  const notStarted = !!state.not_started;
  // Scheiben-Rechner: Gewicht in den ersten offenen Arbeitssatz der Übung übernehmen
  const plateEx = tool !== null && tool !== "timer" ? state.exercises.find((e) => e.key === tool.plates) : undefined;
  const plateSet = plateEx?.sets.find((x) => !x.completed && x.set_type !== "warmup") ?? plateEx?.sets.find((x) => !x.completed);
  const warmEx = warmKey ? state.exercises.find((e) => e.key === warmKey) : undefined;
  const warmWork = warmEx?.sets.find((x) => x.set_type !== "warmup" && x.weight_kg != null)?.weight_kg
    ?? (warmEx?.exercise_id ? compareTo[warmEx.exercise_id]?.sets.find((x) => x.weight_kg != null)?.weight_kg : null) ?? null;
  // Aufwärmsätze ersetzen: offene Aufwärmsätze raus, berechnete vor die Arbeitssätze (erledigte bleiben)
  const applyWarmup = (sets: WarmupSet[]) => {
    if (!warmEx) return;
    updateEx(warmEx.key, (e) => {
      const done = e.sets.filter((x) => x.set_type === "warmup" && x.completed);
      const work = e.sets.filter((x) => x.set_type !== "warmup");
      const fresh: TrackerSet[] = sets.slice(done.length).map((w) => ({
        id: crypto.randomUUID(), set_type: "warmup", weight_kg: w.kg, reps: w.reps, rpe: null, rir: null,
        duration_seconds: null, distance_m: null, completed: false, completed_at: null,
      }));
      return { ...e, sets: [...done, ...fresh, ...work] };
    });
    setWarmKey(null);
  };
  const applyPlates = (kg: number) => {
    if (plateEx && plateSet) updateSet(plateEx.key, plateSet.id, { weight_kg: kg });
    setTool(null);
  };
  // KI-Formcheck: erkannte Wiederholungen in den ersten offenen Satz der Übung übernehmen
  const formEx = formKey ? state.exercises.find((e) => e.key === formKey) : undefined;
  const formMovement = movementForSlug(formEx?.slug);
  const formSet = formEx?.sets.find((x) => !x.completed && x.set_type !== "warmup") ?? formEx?.sets.find((x) => !x.completed);
  const applyFormReps = (reps: number) => {
    if (formEx && formSet) updateSet(formEx.key, formSet.id, { reps });
    setFormKey(null);
  };

  return (
    <div className="mx-auto max-w-2xl pb-40">
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur lg:top-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-40">
            <h1 className="truncate text-lg font-semibold">{FREE_WORKOUT_TITLES.has(state.title ?? "") ? t("workout.freeWorkout") : state.title}</h1>
            <p className="text-sm tabular-nums text-fg-3" aria-live="off">
              {formatDuration(duration)} · {stats.sets} {t("workout.totalSets")} · {stats.volume} kg
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!online && <WifiOff className="size-4 text-warning" aria-label={t("workout.offline")} />}
            <span className="sr-only" role="status">{syncing ? t("workout.syncing") : pendingSync ? "" : t("workout.synced")}</span>
            {notStarted ? (
              <Button size="sm" data-testid="tracker-start" onClick={() => mutate((s) => startClock(s), { immediate: true })}>
                <Play className="size-4" aria-hidden />{t("workout.startClock")}
              </Button>
            ) : (
            <Button size="sm" variant="secondary" aria-label={paused ? t("workout.resume") : t("workout.pause")}
              onClick={() => mutate((s) => paused
                ? { ...s, status: "in_progress", paused_seconds: s.paused_seconds + Math.floor((Date.now() - Date.parse(s.paused_at ?? new Date().toISOString())) / 1000), paused_at: null }
                : { ...s, status: "paused", paused_at: new Date().toISOString() }, { immediate: true })}>
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </Button>
            )}
            <Button size="sm" variant="ghost" data-testid="tracker-timer" aria-label={t("trainingTools.timer.open")} onClick={() => setTool("timer")}><TimerReset className="size-4" aria-hidden /></Button>
            <Button size="sm" variant={notStarted ? "secondary" : "primary"} onClick={() => setConfirm("finish")}>{t("workout.finish")}</Button>
            <IconAction data-testid="tracker-abandon" label={t("workout.abandonLabel")} className="hover:text-danger"
              onClick={() => setConfirm("abandon")}><Trash2 className="size-4" aria-hidden /></IconAction>
          </div>
        </div>
        {!online && <p className="mt-2 text-xs text-warning">{t("workout.offline")}</p>}
      </div>

      {notStarted && <Alert tone="info" className="mb-4" data-testid="tracker-not-started">{t("workout.clockHint")}</Alert>}
      {notice && !sessionId && <Alert tone="info" className="mb-4" data-testid="tracker-notice">{notice}</Alert>}
      {state.status !== "completed" && (Object.keys(ghosts).length > 0) && (
        <GhostBar weeks={ghostWeeks} onPick={pickGhost} exercises={state.exercises} ghost={ghostWeeks ? (ghosts[ghostWeeks] ?? {}) : null} />
      )}
      {paused && <Alert tone="info" className="mb-4">{t("workout.pausedHint")} <button type="button" className="underline" onClick={() => mutate((s) => ({ ...s, status: "in_progress", paused_seconds: s.paused_seconds + Math.floor((Date.now() - Date.parse(s.paused_at ?? new Date().toISOString())) / 1000), paused_at: null }), { immediate: true })}>{t("workout.resume")}</button></Alert>}

      {confirm && (
        <Card className="mb-4 space-y-3 border-gold/50 p-4" role="alertdialog" aria-labelledby="confirm-title">
          <p id="confirm-title" className="font-medium">{confirm === "finish" ? t("workout.finishConfirm") : t("workout.abandonConfirm")}</p>
          {confirm === "abandon" && <p className="text-sm text-fg-2">{t("workout.abandonHint")}</p>}
          {confirm === "finish" && (
            <>
              <label className="block space-y-1 text-sm">
                <span className="text-fg-2">{t("workout.exertion")}</span>
                <Select value={state.perceived_exertion ?? ""} onChange={(e) => mutate((s) => ({ ...s, perceived_exertion: e.target.value ? Number(e.target.value) : null }))}>
                  <option value="">–</option>
                  {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </Select>
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-fg-2">{t("workout.notes")}</span>
                <Textarea value={state.notes} maxLength={4000} onChange={(e) => mutate((s) => ({ ...s, notes: e.target.value }))} />
              </label>
            </>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {confirm === "finish" && <Button variant="ghost" onClick={() => setConfirm("abandon")}>{t("workout.abandon")}</Button>}
            <Button variant="secondary" onClick={() => setConfirm(null)}>{t("common.cancel")}</Button>
            <Button variant={confirm === "abandon" ? "danger" : "primary"} onClick={() => {
              // Noch nicht gestartetes freies Training verwerfen: existiert nur lokal, nichts zu übertragen
              if (confirm === "abandon" && state.not_started) {
                deleteLocalSession(state.id).finally(() => router.push(paths.home));
                setConfirm(null);
                return;
              }
              const finishedAt = new Date().toISOString();
              mutate((s) => ({
                ...startClock(s),
                status: confirm === "finish" ? "completed" : "abandoned",
                finished_at: finishedAt,
                paused_seconds: s.paused_at ? s.paused_seconds + Math.floor((Date.now() - Date.parse(s.paused_at)) / 1000) : s.paused_seconds,
                paused_at: null,
              }), { immediate: true });
              setConfirm(null);
              setRestEnd(null);
              if (confirm === "abandon") router.push(paths.home);
            }}>{confirm === "abandon" ? t("workout.abandon") : t("common.confirm")}</Button>
          </div>
        </Card>
      )}

      <ol className="space-y-4">
        {state.exercises.map((ex, exIndex) => {
          const prev = ex.exercise_id ? compareTo[ex.exercise_id] : undefined;
          const showWeight = ex.measure === "reps_weight";
          const showReps = ex.measure.includes("reps");
          const showTime = ex.measure.includes("time");
          const showDist = ex.measure.includes("distance");
          const video = ex.exercise_id ? videos[ex.exercise_id] : undefined;
          let workIdx = 0;
          const circuit = ex.group_key ? state.circuits?.find((c) => c.key === ex.group_key) : undefined;
          const firstOfCircuit = circuit && state.exercises.findIndex((e) => e.group_key === circuit.key) === exIndex;
          const circuitMembers = circuit ? state.exercises.filter((e) => e.group_key === circuit.key && !e.skipped) : [];
          return (
            <li key={ex.key}>
              {circuit && firstOfCircuit && (
                <Card className="mb-2 border-gold/50 bg-gold/5 p-4" data-testid={`circuit-head-${circuit.key}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-gold">{circuitTitle(t as never, circuit)}</h2>
                      <p className="text-xs text-fg-2">{circuitSummary(t as never, circuit, circuitMembers.length)}</p>
                      {circuit.result && <p className="text-sm font-medium" data-testid="circuit-head-result">{resultText(t as never, circuit.result, circuit.rounds)}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" data-testid="circuit-open" disabled={circuitMembers.length === 0} onClick={() => setCircuitOpen(circuit.key)}>
                        <Play className="size-4" aria-hidden />{circuit.run && circuit.run.finishedAt === null ? t("circuit.tracker.resume") : circuit.result ? t("circuit.result.title") : t("circuit.tracker.start")}
                      </Button>
                      {!circuit.run && <Button size="sm" variant="ghost" onClick={() => dissolveCircuit(circuit.key)}>{t("circuit.tracker.dissolve")}</Button>}
                    </div>
                  </div>
                </Card>
              )}
              <Card className={cn("p-4", ex.skipped && "[&_h2]:text-fg-3")} data-testid={`exercise-${exIndex}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold [overflow-wrap:anywhere]">{ex.group_key && <span className="mr-1 text-gold">{ex.group_key}</span>}{ex.name}</h2>
                    {ex.original_name && <p className="text-xs text-fg-3">{t("trainingTools.swap.original", { name: ex.original_name })}</p>}
                    {ex.target && <p className="text-xs text-fg-3">{t("workout.target")}: {ex.target}</p>}
                    {ex.notes && <p className="text-xs text-fg-3">{t("workout.exerciseNote")}: {ex.notes}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end">
                    {ex.exercise_id && (
                      <IconAction data-testid="exercise-info-open" label={t("workout.exerciseInfo")}
                        onClick={() => setInfoKey(ex.key)}><Info className="size-4" aria-hidden /></IconAction>
                    )}
                    {muscleImageUrl(ex.slug, locale) && (
                      <IconAction label={t("training.muscleImageShow")} aria-expanded={musclesOpen === ex.key}
                        onClick={() => setMusclesOpen((k) => (k === ex.key ? null : ex.key))}><PersonStanding className="size-4" aria-hidden /></IconAction>
                    )}
                    <IconAction data-testid="swap-open" label={t("trainingTools.swap.button")} disabled={ex.sets.some((s) => s.completed)}
                      onClick={() => (ex.exercise_id ? setSwapKey(ex.key) : setPicker({ mode: "replace", key: ex.key }))}><Repeat className="size-4" aria-hidden /></IconAction>
                    <IconAction data-testid="exercise-skip" label={ex.skipped ? t("workout.skipUndoLabel") : t("workout.skip")}
                      className={cn(ex.skipped && "text-gold hover:text-gold-light")}
                      onClick={() => updateEx(ex.key, (e) => ({ ...e, skipped: !e.skipped }))}><SkipForward className="size-4" aria-hidden /></IconAction>
                    <IconAction label={t("workout.removeExercise")}
                      onClick={() => {
                        // Leere Übung ohne Eingaben direkt entfernen, sonst erst nachfragen
                        const hasData = ex.sets.some((x) => x.completed || x.weight_kg != null || x.reps != null || x.duration_seconds != null || x.distance_m != null);
                        if (hasData) setRemoveKey(ex.key); else removeExercise(ex.key);
                      }}><Trash2 className="size-4" aria-hidden /></IconAction>
                  </div>
                </div>
                {ex.exercise_id && warnings[ex.exercise_id] && !ex.skipped && (
                  <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-warning/40 bg-warning/10 px-2 py-1.5 text-xs text-warning" data-testid="exercise-warning"><Bandage className="mt-0.5 size-3.5 shrink-0" aria-hidden />{warnings[ex.exercise_id]}</p>
                )}
                {(video || showWeight || (showReps && movementForSlug(ex.slug))) && !ex.skipped && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {video && (video.kind === "upload" ? (
                      <Button size="sm" variant="secondary" aria-expanded={videoOpen === ex.key} onClick={() => setVideoOpen((k) => (k === ex.key ? null : ex.key))}>
                        <Video className="size-4" aria-hidden />{videoOpen === ex.key ? t("trainingTools.video.hide") : t("trainingTools.video.show")}
                      </Button>
                    ) : (
                      <a href={video.src} target="_blank" rel="noopener noreferrer nofollow" className={buttonClasses("secondary", "sm")}>
                        <ExternalLink className="size-4" aria-hidden />{t("trainingTools.video.show")}
                      </a>
                    ))}
                    {showWeight && !circuit && (
                      <Button size="sm" variant="secondary" data-testid="warmup-open" onClick={() => setWarmKey(ex.key)}>
                        <Flame className="size-4" aria-hidden />{t("gymTools.warmup.open")}
                      </Button>
                    )}
                    {showWeight && (
                      <Button size="sm" variant="secondary" data-testid="plates-open" onClick={() => setTool({ plates: ex.key })}>
                        <Disc3 className="size-4" aria-hidden />{t("trainingTools.plates.open")}
                      </Button>
                    )}
                    {showReps && movementForSlug(ex.slug) && (
                      <Button size="sm" variant="secondary" data-testid="form-check-open" onClick={() => setFormKey(ex.key)}>
                        <ScanEye className="size-4" aria-hidden />{t("formCheck.open")}
                      </Button>
                    )}
                  </div>
                )}
                {ex.exercise_id && showWeight && !ex.skipped && state.status !== "completed" && (
                  <MachineSettingRow key={ex.exercise_id} exerciseId={ex.exercise_id} items={machines[ex.exercise_id] ?? []} />
                )}
                {videoOpen === ex.key && video?.kind === "upload" && (
                  <video src={video.src} controls playsInline autoPlay muted preload="metadata" aria-label={t("trainingTools.video.playerLabel", { name: ex.name })}
                    className="mt-3 aspect-video w-full rounded-lg border border-line bg-black" />
                )}
                {removeKey === ex.key && (
                  <div className="mt-3 space-y-2 rounded-lg border border-danger/50 p-3" role="alertdialog" aria-labelledby={`rm-${ex.key}`}>
                    <p id={`rm-${ex.key}`} className="text-sm">{t("workout.removeExerciseConfirm", { name: ex.name })}</p>
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setRemoveKey(null)}>{t("common.cancel")}</Button>
                      <Button size="sm" variant="danger" onClick={() => removeExercise(ex.key)}>{t("workout.removeExerciseYes")}</Button>
                    </div>
                  </div>
                )}
                {musclesOpen === ex.key && muscleImageUrl(ex.slug, locale) && (
                  // eslint-disable-next-line @next/next/no-img-element -- statisches, bereits optimiertes WebP
                  <img src={muscleImageUrl(ex.slug, locale)!} alt={t("training.muscleImageAlt", { name: ex.name })} width={720} height={900}
                    className="mx-auto mt-3 h-auto w-full max-w-xs rounded-lg border border-line" />
                )}
                {ex.skipped ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2" role="status" data-testid="exercise-skipped">
                    <p className="flex min-w-0 items-start gap-2 text-sm text-fg-2">
                      <SkipForward className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                      <span>{ex.sets.some((x) => x.completed)
                        ? t("workout.skippedHintDone", { count: ex.sets.filter((x) => x.completed).length })
                        : t("workout.skippedHint")}</span>
                    </p>
                    <Button size="sm" variant="secondary" data-testid="exercise-skip-undo" aria-label={t("workout.skipUndoLabel")}
                      onClick={() => updateEx(ex.key, (e) => ({ ...e, skipped: false }))}>
                      <Undo2 className="size-4" aria-hidden />{t("workout.skipUndo")}
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-[2.5rem_1fr_repeat(var(--cols),minmax(0,5rem))_3rem] items-center gap-2 text-[11px] uppercase tracking-wide text-fg-3"
                      style={{ "--cols": [showWeight, showReps, showTime, showDist].filter(Boolean).length } as React.CSSProperties}>
                      <span>{t("workout.set")}</span>
                      <span className={cn(ghostWeeks && "text-gold")}>{ghostWeeks ? t("smart.training.ghost.column", { n: ghostWeeks }) : t("workout.previous")}</span>
                      {showWeight && <span>{t("workout.weight")}</span>}
                      {showReps && <span>{t("workout.reps")}</span>}
                      {showTime && <span>{t("workout.time")}</span>}
                      {showDist && <span>{t("workout.distance")}</span>}
                      <span className="sr-only">{t("workout.done")}</span>
                    </div>
                    <ul className="mt-1 space-y-1.5">
                      {ex.sets.map((s) => {
                        const isWarm = s.set_type === "warmup";
                        const label = isWarm ? t("workout.warmup") : String(++workIdx);
                        const p = !isWarm ? prev?.sets[workIdx - 1] : undefined;
                        const prevText = p ? [p.weight_kg != null && `${p.weight_kg} kg`, p.reps != null && `× ${p.reps}`, p.duration_seconds != null && `${p.duration_seconds} s`, p.distance_m != null && `${p.distance_m} m`].filter(Boolean).join(" ") : "–";
                        return (
                          <li key={s.id}
                            className={cn("grid grid-cols-[2.5rem_1fr_repeat(var(--cols),minmax(0,5rem))_3rem] items-center gap-2 rounded-lg px-1 py-1", s.completed && "bg-success/10")}
                            style={{ "--cols": [showWeight, showReps, showTime, showDist].filter(Boolean).length } as React.CSSProperties}>
                            <span className={cn("text-center text-sm font-semibold", isWarm ? "text-warning" : "text-fg-2")}>{label}</span>
                            <button type="button" className="truncate text-left text-xs text-fg-3 hover:text-fg" disabled={!p}
                              onClick={() => p && updateSet(ex.key, s.id, { weight_kg: p.weight_kg, reps: p.reps, duration_seconds: p.duration_seconds, distance_m: p.distance_m })}>
                              {prevText}
                            </button>
                            {showWeight && <NumInput label={`${t("workout.weight")} ${label}`} value={s.weight_kg} decimal onChange={(v) => updateSet(ex.key, s.id, { weight_kg: v })} />}
                            {showReps && <NumInput label={`${t("workout.reps")} ${label}`} value={s.reps} onChange={(v) => updateSet(ex.key, s.id, { reps: v })} />}
                            {showTime && <NumInput label={`${t("workout.time")} ${label}`} value={s.duration_seconds} onChange={(v) => updateSet(ex.key, s.id, { duration_seconds: v })} />}
                            {showDist && <NumInput label={`${t("workout.distance")} ${label}`} value={s.distance_m} onChange={(v) => updateSet(ex.key, s.id, { distance_m: v })} />}
                            <button type="button" onClick={() => toggleDone(ex, s)} aria-pressed={s.completed} aria-label={`${t("workout.done")} ${label}`}
                              className={cn("flex size-11 items-center justify-center rounded-lg border transition-colors", s.completed ? "border-success bg-success text-bg" : "border-line text-fg-3 hover:border-gold")}>
                              <Check className="size-5" aria-hidden />
                            </button>
                            {prFlash === ex.key + s.id && (
                              <p className="col-span-full flex items-center gap-1 text-sm font-medium text-gold" role="status">
                                <Trophy className="size-4" aria-hidden />{t("workout.newPr")}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {showWeight && ex.exercise_id && !formDone[ex.key] && (
                      <AutopilotChip ex={ex} last={previous[ex.exercise_id]?.sets[0]}
                        onApply={(factor) => {
                          updateEx(ex.key, (e) => ({ ...e, sets: e.sets.map((x) => (!x.completed && x.set_type !== "warmup" && x.weight_kg != null && x.weight_kg > 0 ? { ...x, weight_kg: adjustWeight(x.weight_kg, factor) } : x)) }));
                          setFormDone((d) => ({ ...d, [ex.key]: "applied" }));
                        }}
                        onDismiss={() => setFormDone((d) => ({ ...d, [ex.key]: "dismissed" }))} />
                    )}
                    {formDone[ex.key] === "applied" && <p className="mt-2 text-xs text-gold" role="status">{t("compass.autopilot.applied")}</p>}
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="ghost" disabled={ex.sets.length >= 30}
                        onClick={() => updateEx(ex.key, (e) => ({ ...e, sets: [...e.sets, emptySet(e.sets.at(-1))] }))}>
                        <Plus className="size-4" aria-hidden />{t("workout.addSet")}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={ex.sets.length === 0}
                        onClick={() => mutate((st) => {
                          const target = st.exercises.find((e) => e.key === ex.key);
                          const last = target?.sets.at(-1);
                          if (!target || !last) return st;
                          return {
                            ...st,
                            deletedSetIds: [...st.deletedSetIds, last.id],
                            exercises: st.exercises.map((e) => (e.key === ex.key ? { ...e, sets: e.sets.slice(0, -1) } : e)),
                          };
                        })}>
                        <Trash2 className="size-4" aria-hidden />{t("workout.removeSet")}
                      </Button>
                    </div>
                  </>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button variant="secondary" className="w-full" onClick={() => setPicker({ mode: "add" })}>
          <Plus className="size-4" aria-hidden />{t("workout.addExercise")}
        </Button>
        <Button variant="secondary" className="w-full" data-testid="circuit-build" disabled={state.exercises.filter((e) => !e.group_key && !e.skipped).length < 2}
          onClick={() => setCreatingCircuit(true)}>
          <Workflow className="size-4" aria-hidden />{t("circuit.tracker.create")}
        </Button>
      </div>

      {restEnd && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gold/40 bg-surface/95 p-3 backdrop-blur" role="timer" aria-live="polite">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-lg font-semibold tabular-nums">
              <Timer className="size-5 text-gold" aria-hidden />{t("workout.restTimer")} {formatDuration(restLeft)}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setRestEnd((r) => (r ? r + 15_000 : r))}>{t("workout.restAdd")}</Button>
              <Button size="sm" onClick={() => setRestEnd(null)}>{t("workout.restSkip")}</Button>
            </div>
          </div>
        </div>
      )}

      <ExerciseInfoDialog
        exercise={(() => { const e = infoKey ? state.exercises.find((x) => x.key === infoKey) : null; return e?.exercise_id ? { id: e.exercise_id, name: e.name } : null; })()}
        onClose={() => setInfoKey(null)}
        load={exerciseInfoAction}
      />
      <SwapSheet
        exercise={(() => { const e = swapKey ? state.exercises.find((x) => x.key === swapKey) : null; return e ? { id: e.exercise_id, name: e.original_name ?? e.name } : null; })()}
        onClose={() => setSwapKey(null)}
        load={exerciseSwapSuggestionsAction}
        onSearchAll={() => { const k = swapKey; setSwapKey(null); if (k) setPicker({ mode: "replace", key: k }); }}
        onPick={(hit, v) => {
          const k = swapKey;
          setSwapKey(null);
          if (!k) return;
          if (v) setVideos((m) => ({ ...m, [hit.id]: v }));
          updateEx(k, (e) => ({ ...e, exercise_id: hit.id, name: hit.name, measure: hit.measure, slug: hit.slug ?? null, original_name: e.original_name ?? e.name }));
          setVideoOpen(null);
        }}
      />

      {(() => {
        const c = circuitOpen ? state.circuits?.find((x) => x.key === circuitOpen) : undefined;
        return (
          <ToolDialog open={!!c} onClose={() => setCircuitOpen(null)} title={c ? circuitTitle(t as never, c) : t("circuit.tracker.start")}>
            {c && <CircuitRunner circuit={c} exercises={state.exercises.filter((e) => e.group_key === c.key && !e.skipped)}
              onCommit={(run, marks, result) => commitCircuit(c.key, run, marks, result)} />}
          </ToolDialog>
        );
      })()}
      <ToolDialog open={creatingCircuit} onClose={() => setCreatingCircuit(false)} title={t("circuit.tracker.create")}>
        <CircuitCreator exercises={state.exercises.filter((e) => !e.group_key && !e.skipped)} onCreate={createCircuit} />
      </ToolDialog>
      <ToolDialog open={tool === "timer"} onClose={() => setTool(null)} title={t("trainingTools.timer.title")} keepMounted>
        <IntervalTimer compact />
      </ToolDialog>
      <ToolDialog open={!!formEx && !!formMovement} onClose={() => setFormKey(null)} title={formEx?.name ?? t("formCheck.title")} wide>
        {formEx && formMovement && <FormCheck key={formEx.key} initialMovement={formMovement} fixedMovement onUseReps={formSet ? applyFormReps : undefined} onClose={() => setFormKey(null)} />}
      </ToolDialog>
      <ToolDialog open={!!warmEx} onClose={() => setWarmKey(null)} title={warmEx ? `${t("gymTools.warmup.title")}: ${warmEx.name}` : t("gymTools.warmup.title")}>
        {warmEx && <WarmupCalculator initialKg={warmWork} onApply={state.status === "completed" ? undefined : applyWarmup} />}
      </ToolDialog>
      <ToolDialog open={tool !== null && tool !== "timer"} onClose={() => setTool(null)} title={t("trainingTools.plates.title")}>
        {plateEx && <PlateCalculator initialKg={plateSet?.weight_kg ?? plateEx.sets.at(-1)?.weight_kg ?? null} onUse={plateSet ? applyPlates : undefined} />}
      </ToolDialog>

      <ExercisePicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        loadInfo={exerciseInfoAction}
        search={searchExercisesForClientAction}
        inWorkout={picker?.mode === "add" ? state.exercises.reduce<Record<string, number>>((acc, e) => {
          if (e.exercise_id) acc[e.exercise_id] = (acc[e.exercise_id] ?? 0) + 1;
          return acc;
        }, {}) : undefined}
        onPick={(hit: PickerHit) => {
          if (picker?.mode === "replace") {
            updateEx(picker.key, (e) => ({ ...e, exercise_id: hit.id, name: hit.name, measure: hit.measure, slug: hit.slug ?? null, planned_exercise_id: e.planned_exercise_id, original_name: e.original_name ?? e.name }));
            setPicker(null);
          } else {
            mutate((s) => ({
              ...s,
              exercises: [...s.exercises, {
                key: crypto.randomUUID(), exercise_id: hit.id, name: hit.name, measure: hit.measure, slug: hit.slug ?? null, planned_exercise_id: null, group_key: "",
                rest_seconds: null, target: "", notes: "", skipped: false, sets: [emptySet(), emptySet(), emptySet()],
              }].slice(0, 60),
            }));
            setPicker(null);
          }
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-fg-3">{label}</p>
    </div>
  );
}

function NumInput({ label, value, onChange, decimal = false }: { label: string; value: number | null; onChange: (v: number | null) => void; decimal?: boolean }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value == null ? "" : String(value));
  }
  return (
    <input
      aria-label={label}
      inputMode={decimal ? "decimal" : "numeric"}
      className="h-11 w-full rounded-lg border border-line bg-bg-2 px-2 text-center text-base tabular-nums text-fg focus:border-gold focus:outline-none"
      value={text}
      onChange={(e) => {
        const raw = e.target.value.replace(",", ".");
        if (!/^\d*\.?\d{0,2}$/.test(raw)) return;
        setText(e.target.value);
        const n = raw === "" ? null : decimal ? parseFloat(raw) : parseInt(raw, 10);
        const v = n == null || !Number.isFinite(n) ? null : n;
        setLastValue(v);
        onChange(v);
      }}
    />
  );
}

/** N3: Vergleich mit dem eigenen Stand vor 4, 8 oder 12 Wochen (Geist-Modus) */
function GhostBar({ weeks, onPick, exercises, ghost }: {
  weeks: GhostWeeks | null; onPick: (w: GhostWeeks | null) => void; exercises: TrackerExercise[]; ghost: PreviousPerformance | null;
}) {
  const { t, locale } = useT();
  const score = ghost ? ghostScore(exercises, ghost) : null;
  const hasGhost = !!ghost && exercises.some((e) => e.exercise_id && ghost[e.exercise_id]);
  const compared = score ? score.ahead + score.even + score.behind : 0;
  const nf = new Intl.NumberFormat(locale === "en" ? "en-GB" : locale === "tr" ? "tr-TR" : "de-DE");
  return (
    <Card className="mb-4 space-y-2 p-3" data-testid="ghost-bar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{t("smart.training.ghost.title")}</p>
        <div className="flex gap-1" role="group" aria-label={t("smart.training.ghost.title")}>
          {[null, ...GHOST_WEEKS].map((w) => (
            <button key={w ?? 0} type="button" aria-pressed={weeks === w} data-testid={`ghost-${w ?? "off"}`} onClick={() => onPick(w)}
              className={cn("min-h-9 rounded-full border px-3 text-xs", weeks === w ? "border-gold bg-gold/15 text-gold" : "border-line text-fg-2 hover:border-gold")}>
              {w ? t("smart.training.ghost.weeks", { n: w }) : t("smart.training.ghost.off")}
            </button>
          ))}
        </div>
      </div>
      {weeks && (!hasGhost ? <p className="text-xs text-fg-3">{t("smart.training.ghost.empty")}</p>
        : !compared ? <p className="text-xs text-fg-3">{t("smart.training.ghost.hint", { n: weeks })}</p>
        : score && (
          <div className="space-y-1" data-testid="ghost-score">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-success">{t("smart.training.ghost.ahead", { n: score.ahead })}</span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-fg-2">{t("smart.training.ghost.even", { n: score.even })}</span>
              <span className="rounded-full bg-warning/15 px-2 py-0.5 text-warning">{t("smart.training.ghost.behind", { n: score.behind })}</span>
            </div>
            {(score.myVolume > 0 || score.ghostVolume > 0) && (
              <p className="text-xs text-fg-3 tabular-nums">{t("smart.training.ghost.volume", { me: nf.format(score.myVolume), then: nf.format(score.ghostVolume) })}</p>
            )}
          </div>
        ))}
    </Card>
  );
}

/** M2 Tagesform-Autopilot: erster Arbeitssatz heute gegen den ersten Arbeitssatz beim letzten Mal. */
function AutopilotChip({ ex, last, onApply, onDismiss }: {
  ex: TrackerExercise;
  last: { weight_kg: number | null; reps: number | null } | undefined;
  onApply: (factor: number) => void;
  onDismiss: () => void;
}) {
  const { t, locale } = useT();
  const work = ex.sets.filter((x) => x.set_type !== "warmup");
  const first = work[0];
  const open = work.filter((x) => !x.completed && x.weight_kg != null && x.weight_kg > 0);
  if (!first?.completed || !open.length) return null;
  const form = dayForm({ weight: first.weight_kg, reps: first.reps }, last ? { weight: last.weight_kg, reps: last.reps } : undefined);
  if (!form) return null;
  const kg = adjustWeight(open[0].weight_kg!, form.factor);
  if (kg === open[0].weight_kg) return null;
  const kgText = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(kg);
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-gold/40 bg-gold/10 p-3 text-sm" data-testid="autopilot">
      <p className="flex items-start gap-2"><Gauge className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t(form.percent > 0 ? "compass.autopilot.up" : "compass.autopilot.down", { pct: Math.abs(form.percent) })}</p>
      <div className="flex flex-wrap gap-2">
      <Button size="sm" data-testid="autopilot-apply" onClick={() => onApply(form.factor)}>{t("compass.autopilot.apply", { kg: kgText })}</Button>
      <Button size="sm" variant="ghost" onClick={onDismiss}>{t("compass.autopilot.dismiss")}</Button>
      </div>
    </div>
  );
}
