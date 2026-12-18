"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipForward, StretchHorizontal, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { ROUTINES, routineSeconds, routineTimeline } from "@/lib/compass/mobility";
import { mmss } from "@/lib/compass/race";

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.35);
    o.onended = () => ctx.close();
  } catch { /* ohne Ton weiter */ }
  if ("vibrate" in navigator) navigator.vibrate?.(150);
}

/** Geführter Mobility-Ablauf mit Countdown je Schritt (läuft komplett im Browser). */
export function MobilityPlayer({ initial }: { initial?: string }) {
  const { t } = useT();
  const [routineKey, setRoutineKey] = useState<string | null>(initial && ROUTINES.some((r) => r.key === initial) ? initial : null);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const [sound, setSound] = useState(true);
  const soundRef = useRef(sound);
  useEffect(() => { soundRef.current = sound; }, [sound]);
  const routine = ROUTINES.find((r) => r.key === routineKey) ?? null;
  const timeline = routine ? routineTimeline(routine) : [];
  const finished = routine !== null && idx >= timeline.length;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running || left > 0 || !routine) return;
    // Schritt abgelaufen: nächster Schritt oder fertig
    const tl = routineTimeline(routine);
    if (soundRef.current) beep();
    const next = idx + 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Timer-Übergang
    setIdx(next);
    if (next < tl.length) setLeft(tl[next].seconds); else setRunning(false);
  }, [left, running, idx, routine]);

  const start = (key: string) => {
    const r = ROUTINES.find((x) => x.key === key)!;
    setRoutineKey(key); setIdx(0); setLeft(routineTimeline(r)[0].seconds); setRunning(true);
  };
  const skip = () => {
    const next = idx + 1;
    setIdx(next);
    if (next < timeline.length) setLeft(timeline[next].seconds); else setRunning(false);
  };

  if (!routine) {
    return (
      <div className="grid gap-3 sm:grid-cols-2" data-testid="mobility-list">
        {ROUTINES.map((r) => (
          <Card key={r.key} className="flex flex-col p-4">
            <p className="flex items-center gap-2 font-semibold"><StretchHorizontal className="size-4 text-gold" aria-hidden />{t(`mobility.routines.${r.key}.name` as MessageKey)}</p>
            <p className="mt-1 text-sm text-fg-2">{t(`mobility.routines.${r.key}.lead` as MessageKey)}</p>
            <p className="mt-2 text-xs text-fg-3">{t("mobility.minutes", { n: Math.round(routineSeconds(r) / 60) })} · {t("mobility.steps_count", { n: r.steps.length })}</p>
            <ol className="mt-2 flex-1 list-decimal space-y-0.5 pl-5 text-xs text-fg-2">
              {r.steps.map((s, i) => <li key={i}>{t(`mobility.steps.${s.step}.name` as MessageKey)}</li>)}
            </ol>
            <Button className="mt-3 self-start" size="sm" data-testid={`mobility-start-${r.key}`} onClick={() => start(r.key)}><Play className="size-4" aria-hidden />{t("mobility.start")}</Button>
          </Card>
        ))}
      </div>
    );
  }

  if (finished) {
    return (
      <Card className="p-6 text-center" data-testid="mobility-done">
        <p className="text-xl font-semibold text-gold">{t("mobility.done")}</p>
        <p className="mt-1 text-sm text-fg-2">{t(`mobility.routines.${routine.key}.name` as MessageKey)} · {mmss(routineSeconds(routine))}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button onClick={() => start(routine.key)}>{t("mobility.again")}</Button>
          <Button variant="secondary" onClick={() => setRoutineKey(null)}>{t("mobility.back")}</Button>
        </div>
      </Card>
    );
  }

  const cur = timeline[idx];
  const nxt = timeline[idx + 1];
  const pct = 100 - (left / cur.seconds) * 100;
  return (
    <Card data-testid="mobility-player">
      <CardBody className="space-y-4 text-center">
        <p className="text-xs uppercase tracking-wide text-fg-3">{t(`mobility.routines.${routine.key}.name` as MessageKey)} · {t("mobility.progress", { n: idx + 1, total: timeline.length })}</p>
        <div>
          <h2 className="text-2xl font-semibold">{t(`mobility.steps.${cur.step}.name` as MessageKey)}</h2>
          {cur.side && <p className="text-sm font-medium text-gold">{t(`mobility.side.${cur.side}` as MessageKey)}</p>}
        </div>
        <p className="text-6xl font-bold tabular-nums" aria-live="off" data-testid="mobility-left">{mmss(Math.max(0, left))}</p>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full bg-gold transition-[width] duration-1000 ease-linear")} style={{ width: `${pct}%` }} /></div>
        <p className="mx-auto max-w-md text-sm text-fg-2">{t(`mobility.steps.${cur.step}.cue` as MessageKey)}</p>
        {nxt && <p className="text-xs text-fg-3">{t("mobility.upNext", { name: t(`mobility.steps.${nxt.step}.name` as MessageKey) + (nxt.side ? ` (${t(`mobility.side.${nxt.side}` as MessageKey)})` : "") })}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}{running ? t("mobility.pause") : t("mobility.resume")}
          </Button>
          <Button variant="secondary" onClick={skip}><SkipForward className="size-4" aria-hidden />{t("mobility.next")}</Button>
          <Button variant="ghost" onClick={() => { setRunning(false); setRoutineKey(null); }}><X className="size-4" aria-hidden />{t("mobility.stop")}</Button>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-fg-3">
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />{t("mobility.sound")}
        </label>
      </CardBody>
    </Card>
  );
}
