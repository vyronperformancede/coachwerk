"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pause, Play, RotateCcw, SkipForward, Square, Volume2, VolumeX } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useBeeper } from "@/components/training/interval-timer";
import {
  activeSecondsOf, applyWalk, completeStep, emomState, formatSeconds, resultText, runResult, startRun, stepDuration, walk,
  type CircuitResult, type CircuitRun,
} from "@/lib/workout/circuit";
import type { TrackerCircuit, TrackerExercise } from "@/lib/workout/tracker-model";

export interface CircuitMark { round: number; ex: number }

type WakeLock = { release: () => Promise<void> };
const SOUND_KEY = "cw-circuit-sound";

/** Vorgabe einer Übung im Zirkel als kurzer Text (Wiederholungen, Zeit, Gewicht). */
function exerciseTarget(ex: TrackerExercise, round: number, t: ReturnType<typeof useT>["t"]) {
  const work = ex.sets.filter((s) => s.set_type !== "warmup");
  const set = work[round] ?? work.at(-1);
  const parts: string[] = [];
  if (ex.work_seconds) parts.push(t("circuit.tracker.seconds", { seconds: ex.work_seconds }));
  else if (set?.reps != null) parts.push(t("circuit.tracker.reps", { reps: set.reps }));
  else if (set?.duration_seconds != null) parts.push(t("circuit.tracker.seconds", { seconds: set.duration_seconds }));
  if (set?.weight_kg != null && set.weight_kg > 0) parts.push(t("circuit.tracker.weight", { kg: set.weight_kg }));
  return parts.join(" · ");
}

/**
 * Geführter Zirkel-Ablauf (klassisch, AMRAP, EMOM). Der Ablauf wird über `onCommit` im Trainingsstand gespeichert
 * (inkl. Satz-Häkchen je Runde), damit er Bildschirmsperre, Offline-Phasen und Neuladen übersteht.
 */
export function CircuitRunner({ circuit: c, exercises, onCommit }: {
  circuit: TrackerCircuit;
  /** Übungen des Zirkels in Reihenfolge (ohne übersprungene) */
  exercises: TrackerExercise[];
  onCommit: (run: CircuitRun | null, marks: CircuitMark[], result: CircuitResult | null) => void;
}) {
  const { t } = useT();
  const n = exercises.length;
  const work = exercises.map((e) => e.work_seconds ?? null);
  const run = c.run;
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(true);
  const { unlock, beep } = useBeeper(sound);
  const wake = useRef<WakeLock | null>(null);
  const lastKey = useRef("");
  const lastBeep = useRef("");

  useEffect(() => {
    try { const v = localStorage.getItem(SOUND_KEY); if (v === "0") setSound(false); } catch { /* privat */ } // eslint-disable-line react-hooks/set-state-in-effect -- einmalig nach dem Mounten
  }, []);

  const running = !!run && run.pausedAt === null && run.finishedAt === null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLock> } };
    if (running && nav.wakeLock && !wake.current) nav.wakeLock.request("screen").then((l) => { wake.current = l; }).catch(() => {});
    if (!running && wake.current) { wake.current.release().catch(() => {}); wake.current = null; }
  }, [running]);
  useEffect(() => () => { wake.current?.release().catch(() => {}); }, []);

  const elapsed = run ? activeSecondsOf(run, now) : 0;

  // ---- Zustand berechnen ---------------------------------------------------
  let phase: "work" | "rest_exercise" | "rest_round" | "emom_rest" | "done" = "work";
  let round = 0, exIdx = 0, remaining: number | null = null, stepKey = "idle";
  let pendingMarks: CircuitMark[] = [];
  let nextRun: CircuitRun | null = null;
  let emomTotal = 0, emomIndex = 0;

  if (run && c.mode === "emom") {
    const st = emomState(c, n, elapsed);
    emomTotal = st.total; emomIndex = st.index;
    // anchorAt = Anzahl bereits abgehakter Intervalle
    const marked = Math.round(run.anchorAt);
    if (st.index > marked || (st.done && run.finishedAt === null)) {
      const upto = Math.min(st.index, st.total);
      for (let i = marked; i < upto; i++) pendingMarks.push({ round: Math.floor(i / n), ex: i % n });
      nextRun = { ...run, anchorAt: Math.max(marked, upto), finishedAt: st.done ? st.total * (c.interval_s ?? 60) : null };
    }
    round = st.round; exIdx = st.ex; remaining = st.remaining;
    phase = st.done || run.finishedAt !== null ? "done" : marked > st.index ? "emom_rest" : "work";
    stepKey = `emom-${st.index}-${phase}`;
  } else if (run) {
    const w = walk(c, work, run, elapsed);
    if (w.completed.length || (w.done && run.finishedAt === null)) {
      pendingMarks = w.completed.map((x) => ({ round: x.round, ex: x.ex }));
      nextRun = applyWalk(c, n, run, w);
    }
    if (w.done || run.finishedAt !== null) phase = "done";
    else if (w.step) {
      phase = w.step.phase; round = w.step.round; exIdx = w.step.ex;
      const d = stepDuration(c, work, w.step);
      remaining = d == null ? null : Math.max(0, Math.ceil(w.at + d - elapsed - 1e-9));
      stepKey = `${w.step.phase}-${w.step.round}-${w.step.ex}`;
    }
  }

  // Zeitgesteuerte Übergänge speichern (abgehakte Sätze, Rundenzeiten, Ende)
  useEffect(() => {
    if (!nextRun) return;
    const done = nextRun.finishedAt !== null;
    onCommit(nextRun, pendingMarks, done ? runResult(c, n, nextRun, elapsed) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuem Übergang
  }, [nextRun?.anchorAt, nextRun?.finishedAt, nextRun?.roundEnds.length]);

  // Signale: Phasenwechsel (Ton + Vibration), Countdown in den letzten 3 Sekunden
  useEffect(() => {
    if (!run) { lastKey.current = ""; return; }
    if (stepKey !== lastKey.current) {
      const first = lastKey.current === "";
      lastKey.current = stepKey;
      if (first) return;
      const rest = phase !== "work";
      beep(phase === "done" ? 990 : rest ? 440 : 990, phase === "done" ? 900 : 450);
      if ("vibrate" in navigator) navigator.vibrate?.(phase === "done" ? [300, 120, 300, 120, 300] : [250]);
      return;
    }
    if (running && remaining !== null && remaining <= 3 && remaining >= 1) {
      const k = `${stepKey}:${remaining}`;
      if (k !== lastBeep.current) { lastBeep.current = k; beep(660, 120); }
    }
  }, [stepKey, remaining, phase, running, run, beep]);

  const start = () => { unlock(); const ts = Date.now(); setNow(ts); onCommit(startRun(ts), [], null); };
  const pause = () => run && onCommit({ ...run, pausedAt: Date.now() }, [], null);
  const resume = () => { if (!run?.pausedAt) return; unlock(); const ts = Date.now(); setNow(ts); onCommit({ ...run, pausedMs: run.pausedMs + ts - run.pausedAt, pausedAt: null }, [], null); };
  const finishNow = () => {
    if (!run) return;
    const fin = { ...run, pausedAt: null, finishedAt: Math.round(elapsed) };
    onCommit(fin, [], runResult(c, n, fin, elapsed));
  };

  /** „Erledigt“ / „Überspringen“ für den aktuellen Schritt */
  const advance = (mark: boolean) => {
    if (!run) return;
    unlock();
    if (c.mode === "emom") {
      const st = emomState(c, n, elapsed);
      if (st.done) return;
      onCommit({ ...run, anchorAt: st.index + 1 }, mark ? [{ round: st.round, ex: st.ex }] : [], null);
      return;
    }
    const base = nextRun ?? run;
    const w = walk(c, work, base, elapsed);
    if (!w.step) return;
    const next = completeStep(c, n, base, w.step, elapsed);
    const marks = [...pendingMarks, ...(mark && w.step.phase === "work" ? [{ round: w.step.round, ex: w.step.ex }] : [])];
    onCommit(next, marks, next.finishedAt !== null ? runResult(c, n, next, elapsed) : null);
  };

  const toggleSound = () => {
    unlock();
    setSound((s) => { try { localStorage.setItem(SOUND_KEY, s ? "0" : "1"); } catch { /* privat */ } return !s; });
  };

  // ---- Anzeige --------------------------------------------------------------
  const cur = exercises[exIdx];
  const nextEx = phase === "rest_exercise" ? exercises[exIdx + 1] : phase === "rest_round" ? exercises[0] : undefined;
  const capLeft = c.mode === "amrap" && run ? Math.max(0, Math.ceil((c.time_cap_s ?? 0) - elapsed)) : null;
  const roundLabel = c.mode === "amrap"
    ? t("circuit.tracker.roundN", { round: round + 1 })
    : t("circuit.tracker.roundOf", { round: Math.min(round + 1, c.rounds), total: c.rounds });
  const big = phase === "done" ? "✓" : remaining !== null ? formatSeconds(remaining) : capLeft !== null ? formatSeconds(capLeft) : formatSeconds(Math.floor(elapsed));
  const phaseLabel = phase === "rest_exercise" ? t("circuit.tracker.restExercise")
    : phase === "rest_round" ? t("circuit.tracker.restRound")
    : phase === "emom_rest" ? t("circuit.tracker.emomRest")
    : phase === "done" ? t("circuit.tracker.finished") : t("trainingTools.timer.phase.work");

  if (!run) {
    return (
      <div className="space-y-4" data-testid="circuit-runner">
        <p className="text-sm text-fg-2">{t(`circuit.modeHints.${c.mode}`)}</p>
        <ol className="space-y-1 text-sm">
          {exercises.map((e, i) => (
            <li key={e.key} className="flex justify-between gap-3 rounded-lg border border-line px-3 py-2">
              <span className="min-w-0 [overflow-wrap:anywhere]">{i + 1}. {e.name}</span>
              <span className="shrink-0 text-fg-3">{exerciseTarget(e, 0, t)}</span>
            </li>
          ))}
        </ol>
        <Button size="lg" className="w-full" data-testid="circuit-go" disabled={n === 0} onClick={start}><Play className="size-5" aria-hidden />{t("circuit.tracker.start")}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="circuit-runner">
      <div className={cn("rounded-2xl border p-4 text-center transition-colors",
        phase === "work" ? "border-gold bg-gold/10" : phase === "done" ? "border-success bg-success/10" : "border-info/60 bg-info/10")}
        role="timer" aria-live="off">
        <p className="text-sm font-medium text-fg-2" data-testid="circuit-round">
          {c.mode === "emom" && phase !== "done" ? `${t("circuit.tracker.intervalOf", { n: Math.min(emomIndex + 1, emomTotal), total: emomTotal })} · ` : ""}
          {phase !== "done" && roundLabel}
        </p>
        <p className={cn("mt-1 text-lg font-semibold uppercase tracking-wide", phase === "work" ? "text-gold" : "text-fg-2")} aria-live="polite">{phaseLabel}</p>
        {phase !== "done" && cur && (phase === "work" || phase === "emom_rest") && (
          <p className="mt-1 text-2xl font-semibold [overflow-wrap:anywhere]" data-testid="circuit-exercise">{cur.name}</p>
        )}
        {phase === "work" && cur && <p className="text-sm text-fg-2">{exerciseTarget(cur, round, t)}</p>}
        <p className="mt-2 text-7xl font-semibold tabular-nums leading-none" data-testid="circuit-display">{big}</p>
        {phase !== "done" && (
          <p className="mt-2 min-h-5 text-sm text-fg-2">
            {nextEx ? t("circuit.tracker.next", { name: nextEx.name }) : phase === "work" && c.mode !== "emom" && exIdx === n - 1 && (c.mode === "amrap" || round < c.rounds - 1) ? t("circuit.tracker.nextRound", { round: round + 2 }) : ""}
          </p>
        )}
        {phase === "done" && c.result && <p className="mt-2 text-base font-medium" data-testid="circuit-result">{resultText(t as never, c.result, c.rounds)}</p>}
        {phase !== "done" && (remaining !== null || capLeft !== null) && (
          <p className="mt-1 text-xs tabular-nums text-fg-3">
            {capLeft !== null && remaining !== null ? `${t("circuit.tracker.timeLeft", { time: formatSeconds(capLeft) })} · ` : ""}
            {t("circuit.tracker.elapsed", { time: formatSeconds(Math.floor(elapsed)) })}
          </p>
        )}
      </div>

      {phase !== "done" ? (
        <div className="grid grid-cols-2 gap-2">
          {phase === "work" ? (
            <Button size="lg" className="col-span-2" data-testid="circuit-done" disabled={!running} onClick={() => advance(true)}><Check className="size-5" aria-hidden />{t("circuit.tracker.done")}</Button>
          ) : phase !== "emom_rest" ? (
            <Button size="lg" variant="secondary" className="col-span-2" disabled={!running} onClick={() => advance(false)}><SkipForward className="size-5" aria-hidden />{t("circuit.tracker.skip")}</Button>
          ) : null}
          {running
            ? <Button variant="secondary" onClick={pause}><Pause className="size-4" aria-hidden />{t("circuit.tracker.pause")}</Button>
            : <Button onClick={resume}><Play className="size-4" aria-hidden />{t("circuit.tracker.resumeTimer")}</Button>}
          <Button variant="ghost" onClick={finishNow}><Square className="size-4" aria-hidden />{t("circuit.tracker.stop")}</Button>
        </div>
      ) : (
        <div className="space-y-2">
          {!!c.result?.round_seconds.length && c.mode !== "emom" && (
            <div className="text-sm">
              <p className="text-fg-3">{t("circuit.result.roundTimes")}</p>
              <p className="tabular-nums">{c.result.round_seconds.map((s) => formatSeconds(s)).join(" · ")}</p>
            </div>
          )}
          <p className="text-xs text-fg-3">{t("circuit.tracker.logHint")}</p>
          <Button variant="ghost" onClick={() => onCommit(null, [], null)}><RotateCcw className="size-4" aria-hidden />{t("circuit.tracker.restart")}</Button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-fg-3">{t("circuit.tracker.keepAwake")}</p>
        <Button variant="ghost" aria-pressed={sound} aria-label={sound ? t("trainingTools.timer.soundOn") : t("trainingTools.timer.soundOff")} onClick={toggleSound}>
          {sound ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
        </Button>
      </div>
    </div>
  );
}
