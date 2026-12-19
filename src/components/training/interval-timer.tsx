"use client";

import { a1Safe } from "@/lib/native/a1";
import { useLiveActivity } from "@/components/native/use-live-activity";
import { NumberInput } from "@/components/ui/number-input";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { formatDuration } from "@/lib/workout/tracker-model";
import {
  buildSchedule, DEFAULT_TIMER, normalizeConfig, snapshotAt, totalSeconds, type TimerConfig, type TimerMode,
} from "@/lib/workout/interval-timer";

const STORAGE_KEY = "cw-interval-timer";
const MODES: TimerMode[] = ["emom", "amrap", "tabata", "custom"];

type WakeLock = { release: () => Promise<void> };

/** Kurze Signaltöne über Web Audio (kein Audio-Download, funktioniert offline). */
export function useBeeper(enabled: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  const unlock = useCallback(() => {
    if (ctx.current || typeof window === "undefined") return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx.current = new AC();
  }, []);
  const beep = useCallback((freq: number, ms: number) => {
    if (!enabled || !ctx.current) return;
    const c = ctx.current;
    if (c.state === "suspended") c.resume().catch(() => {});
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq; o.type = "sine";
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.4, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
    o.connect(g).connect(c.destination);
    o.start(); o.stop(c.currentTime + ms / 1000 + 0.02);
  }, [enabled]);
  return { unlock, beep };
}

function NumberField({ label, value, onChange, min, max, step = 1, suffix }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="text-fg-2">{label}{suffix ? ` (${suffix})` : ""}</span>
      {/* Wert erst übernehmen, wenn er gültig ist – sonst springt "45" beim Tippen über "4" aufs Minimum */}
      <NumberInput integer min={min} max={max} value={value} onValue={onChange} data-step={step}
        className="h-11 w-full tabular-nums" />
    </label>
  );
}

/**
 * Intervall-Timer: EMOM, AMRAP, Tabata, eigene Intervalle. Zeit läuft über Zeitstempel (kein Drift beim
 * Sperren des Bildschirms), Signaltöne in den letzten 3 Sekunden, Vibration beim Phasenwechsel, Bildschirm bleibt an.
 */
export function IntervalTimer({ compact = false }: { compact?: boolean }) {
  const { t, locale } = useT();
  const [config, setConfig] = useState<TimerConfig>(DEFAULT_TIMER.tabata);
  const [sound, setSound] = useState(true);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [pausedMs, setPausedMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [amrapRounds, setAmrapRounds] = useState(0);
  const lastSecond = useRef<string>("");
  const wake = useRef<WakeLock | null>(null);
  const { unlock, beep } = useBeeper(sound);

  // Gespeicherte Einstellungen laden
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { config?: TimerConfig; sound?: boolean };
      // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Laden aus localStorage nach dem Mounten
      if (saved.config?.mode && MODES.includes(saved.config.mode)) setConfig(normalizeConfig(saved.config));
      if (typeof saved.sound === "boolean") setSound(saved.sound);
    } catch { /* ungültige Daten ignorieren */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ config, sound })); } catch { /* privat/voll */ }
  }, [config, sound]);

  const schedule = useMemo(() => buildSchedule(config), [config]);
  const total = totalSeconds(schedule);
  const running = startedAt !== null && pausedAt === null;
  const elapsed = startedAt === null ? 0 : ((pausedAt ?? now) - startedAt - pausedMs) / 1000;
  const snap = snapshotAt(schedule, elapsed);
  const finished = startedAt !== null && snap.phase === "done";

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [running]);

  // Bildschirm anlassen, solange der Timer läuft
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLock> } };
    if (running && !finished && nav.wakeLock && !wake.current) {
      nav.wakeLock.request("screen").then((l) => { wake.current = l; }).catch(() => {});
    }
    if ((!running || finished) && wake.current) { wake.current.release().catch(() => {}); wake.current = null; }
  }, [running, finished]);
  useEffect(() => () => { wake.current?.release().catch(() => {}); }, []);

  // Signale: Countdown in den letzten 3 Sekunden, langer Ton beim Phasenwechsel
  useEffect(() => {
    if (startedAt === null) return;
    const key = `${snap.segmentIndex}:${snap.remaining}`;
    if (key === lastSecond.current) return;
    const prev = lastSecond.current;
    lastSecond.current = key;
    if (!prev) return;
    const [prevIndex] = prev.split(":").map(Number);
    if (snap.segmentIndex !== prevIndex) {
      beep(snap.phase === "rest" ? 440 : 990, snap.phase === "done" ? 900 : 450);
      if ("vibrate" in navigator) navigator.vibrate?.(snap.phase === "done" ? [300, 120, 300, 120, 300] : [250]);
      // iPhone-App: Ansage über AirPods/Lautsprecher (Musik wird kurz leiser)
      if (sound) void a1Safe((p) => p.speak({ text: t(`trainingTools.timer.phase.${snap.phase}`), lang: locale }));
    } else if (running && snap.remaining <= 3 && snap.remaining >= 1) {
      beep(660, 120);
    }
  }, [snap.segmentIndex, snap.remaining, snap.phase, startedAt, running, beep, sound, t, locale]);

  const start = () => {
    unlock();
    if (startedAt === null || finished) {
      lastSecond.current = "";
      setAmrapRounds(0);
      setPausedMs(0); setPausedAt(null);
      const ts = Date.now(); setNow(ts); setStartedAt(ts);
      return;
    }
    if (pausedAt !== null) { setPausedMs((p) => p + Date.now() - pausedAt); setPausedAt(null); setNow(Date.now()); }
  };
  const pause = () => setPausedAt(Date.now());
  const reset = () => { setStartedAt(null); setPausedAt(null); setPausedMs(0); setAmrapRounds(0); lastSecond.current = ""; };
  const set = (patch: Partial<TimerConfig>) => setConfig((c) => normalizeConfig({ ...c, ...patch }));

  // iPhone-App: aktuelle Phase als Live-Aktivität (Sperrbildschirm, Dynamic Island)
  const seg = schedule[snap.segmentIndex];
  useLiveActivity(startedAt === null || finished || !seg ? null : {
    kind: "interval", title: t(`trainingTools.timer.modes.${config.mode}`),
    label: `${t(`trainingTools.timer.phase.${snap.phase}`)}${snap.round > 0 && config.mode !== "amrap" ? ` · ${snap.round}/${config.rounds}` : ""}`,
    endsAt: pausedAt === null ? startedAt + pausedMs + (seg.start + seg.duration) * 1000 : undefined,
    paused: pausedAt !== null,
  });

  const phaseLabel = startedAt === null ? t(`trainingTools.timer.modes.${config.mode}`) : t(`trainingTools.timer.phase.${snap.phase}`);
  const display = startedAt === null ? formatDuration(total) : formatDuration(Math.max(0, snap.remaining));
  const roundText = config.mode === "amrap"
    ? (startedAt !== null ? t("trainingTools.timer.roundsDone", { count: amrapRounds }) : "")
    : snap.round > 0 ? t("trainingTools.timer.roundOf", { round: snap.round, total: config.rounds }) : "";

  return (
    <div className="space-y-4" data-testid="interval-timer">
      {startedAt === null && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t("trainingTools.timer.title")}>
            {MODES.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={config.mode === m}
                onClick={() => setConfig((c) => normalizeConfig({ ...DEFAULT_TIMER[m], prepareSec: c.prepareSec }))}
                className={cn("min-h-11 rounded-lg border px-3 text-sm font-medium", config.mode === m ? "border-gold bg-gold/15 text-gold" : "border-line hover:border-gold/60")}>
                {t(`trainingTools.timer.modes.${m}`)}
              </button>
            ))}
          </div>
          <p className="text-sm text-fg-2">{t(`trainingTools.timer.modeHints.${config.mode}`)}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {config.mode === "amrap" && (
              <NumberField label={t("trainingTools.timer.duration")} suffix={t("trainingTools.timer.minutes")} min={1} max={120}
                value={Math.round(config.durationSec / 60)} onChange={(v) => set({ durationSec: v * 60 })} />
            )}
            {config.mode === "emom" && (
              <>
                <NumberField label={t("trainingTools.timer.rounds")} min={1} max={99} value={config.rounds} onChange={(v) => set({ rounds: v })} />
                <NumberField label={t("trainingTools.timer.interval")} suffix={t("trainingTools.timer.seconds")} min={10} max={600} step={5}
                  value={config.intervalSec} onChange={(v) => set({ intervalSec: v })} />
              </>
            )}
            {(config.mode === "tabata" || config.mode === "custom") && (
              <>
                <NumberField label={t("trainingTools.timer.rounds")} min={1} max={99} value={config.rounds} onChange={(v) => set({ rounds: v })} />
                <NumberField label={t("trainingTools.timer.work")} suffix={t("trainingTools.timer.seconds")} min={5} max={600} step={5}
                  value={config.workSec} onChange={(v) => set({ workSec: v })} />
                <NumberField label={t("trainingTools.timer.rest")} suffix={t("trainingTools.timer.seconds")} min={0} max={600} step={5}
                  value={config.restSec} onChange={(v) => set({ restSec: v })} />
              </>
            )}
            <NumberField label={t("trainingTools.timer.prepare")} suffix={t("trainingTools.timer.seconds")} min={0} max={60} step={5}
              value={config.prepareSec} onChange={(v) => set({ prepareSec: v })} />
          </div>
        </>
      )}

      <div className={cn("rounded-2xl border p-4 text-center transition-colors",
        startedAt === null ? "border-line" : snap.phase === "work" ? "border-gold bg-gold/10" : snap.phase === "rest" ? "border-info/60 bg-info/10" : snap.phase === "done" ? "border-success bg-success/10" : "border-line bg-surface-2")}
        role="timer" aria-live="off">
        <p className={cn("text-lg font-semibold uppercase tracking-wide", snap.phase === "work" && startedAt !== null ? "text-gold" : "text-fg-2")} aria-live="polite">{phaseLabel}</p>
        <p className={cn("font-semibold tabular-nums leading-none", compact ? "text-6xl" : "text-7xl sm:text-8xl")} data-testid="timer-display">{display}</p>
        <p className="mt-2 min-h-6 text-sm text-fg-2">{roundText}</p>
        {startedAt !== null && (
          <div className="mt-3 h-2 rounded-full bg-surface-2" aria-hidden>
            <div className="h-2 rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(snap.progress * 100)}%` }} />
          </div>
        )}
        <p className="mt-2 text-xs text-fg-3 tabular-nums">{t("trainingTools.timer.total", { time: formatDuration(Math.floor(Math.min(elapsed, total))) + " / " + formatDuration(total) })}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {running && !finished
          ? <Button size="lg" variant="secondary" onClick={pause}><Pause className="size-5" aria-hidden />{t("trainingTools.timer.pause")}</Button>
          : <Button size="lg" data-testid="timer-start" onClick={start}><Play className="size-5" aria-hidden />{startedAt !== null && !finished ? t("trainingTools.timer.resume") : t("trainingTools.timer.start")}</Button>}
        {config.mode === "amrap" && startedAt !== null && !finished && (
          <Button size="lg" variant="secondary" onClick={() => setAmrapRounds((r) => r + 1)}>{t("trainingTools.timer.addRound")}</Button>
        )}
        {startedAt !== null && <Button size="lg" variant="ghost" onClick={reset}><RotateCcw className="size-5" aria-hidden />{t("trainingTools.timer.reset")}</Button>}
        <Button variant="ghost" aria-pressed={sound} aria-label={sound ? t("trainingTools.timer.soundOn") : t("trainingTools.timer.soundOff")} onClick={() => { unlock(); setSound((s) => !s); }}>
          {sound ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}
        </Button>
      </div>
      <p className="text-center text-xs text-fg-3">{t("trainingTools.timer.keepAwake")}</p>
    </div>
  );
}
