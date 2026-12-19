"use client";

import { useLiveActivity } from "@/components/native/use-live-activity";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Timer } from "lucide-react";
import { useT } from "@/i18n/client";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { FASTING_PROTOCOLS, fastingProgress, formatDuration } from "@/lib/nutrition/day-goals";
import { endFastAction, startFastAction, updateFastStartAction } from "@/server/nutrition-goals-actions";
import type { FastingSession } from "@/server/nutrition-goals";

/** Wert für <input type="datetime-local"> in lokaler Zeit. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Fastentimer: Ring mit Fortschritt, Restzeit, Zielzeitpunkt; Start mit Protokoll-Auswahl.
 * compact = Karte im Tagebuch, sonst volle Seite mit eigener Dauer und Startzeit-Korrektur.
 */
export function FastingTimer({ active, last, defaultHours, compact = false }: { active: FastingSession | null; last: FastingSession | null; defaultHours: number; compact?: boolean }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [hours, setHours] = useState<number>(defaultHours);
  const [custom, setCustom] = useState("");
  const [editStart, setEditStart] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; key: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    // Uhrzeit erst im Browser setzen (kein Hydrationsunterschied), dann sekündlich während eines Fastens
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = active ? setInterval(tick, 1000) : undefined;
    return () => { clearTimeout(first); if (id) clearInterval(id); };
  }, [active]);

  // Uhrzeit erst nach dem Mounten formatieren: Auf dem Server (UTC) entstünde sonst eine falsche Ortszeit,
  // die wegen suppressHydrationWarning stehen bliebe.
  const time = (d: Date) => now === null ? "…" : new Intl.DateTimeFormat(intlTag(locale), { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => start(async () => {
    setMsg(null);
    try {
      const r = await fn();
      setMsg(r.ok ? (r.message ? { ok: true, key: r.message } : null) : { ok: false, key: r.error ?? "errors.generic" });
      if (r.ok) { setEditStart(null); router.refresh(); }
    } catch { setMsg({ ok: false, key: "diary.offline" }); }
  });

  const p = active && now !== null ? fastingProgress(active.started_at, active.target_hours, now) : null;
  const r = 52; const c = 2 * Math.PI * r;
  const goalAt = active ? new Date(new Date(active.started_at).getTime() + active.target_hours * 3_600_000) : null;
  // iPhone-App: Fasten als Live-Aktivität; bleibt beim Verlassen der Seite, endet mit dem Fasten
  useLiveActivity(active ? { kind: "fasting", title: t("nutriGoals.fasting.title"), label: t("nutriGoals.fasting.hours", { hours: active.target_hours }),
    startedAt: new Date(active.started_at).getTime(), endsAt: goalAt!.getTime() } : null, { persist: "fasting" });

  return (
    <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="fasting-title" data-testid="fasting-timer">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="fasting-title" className="flex items-center gap-2 font-semibold"><Timer className="size-4 text-gold" aria-hidden />{t("nutriGoals.fasting.title")}</h2>
        {compact && <Link href="/kunde/ernaehrung/fasten" className="text-sm text-gold underline-offset-2 hover:underline">{t("nutriGoals.fasting.open")}</Link>}
      </div>

      {active ? (
        <div className={compact ? "flex items-center gap-4" : "flex flex-col items-center gap-4 text-center"}>
          <div className={`relative shrink-0 ${compact ? "size-24" : "size-56"}`}>
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-surface-2" />
              <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round"
                className={p?.reached ? "stroke-success" : "stroke-gold"} strokeDasharray={`${(p?.pct ?? 0) * c} ${c}`} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`font-semibold tabular-nums ${compact ? "text-base" : "text-3xl"}`} data-testid="fasting-elapsed" suppressHydrationWarning>
                {p ? formatDuration(p.elapsedMs, !compact) : "–"}
              </span>
              {!compact && <span className="text-xs text-fg-3">{t("nutriGoals.fasting.hours", { hours: active.target_hours })}</span>}
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium" role="status" aria-live="off">
              {p?.reached
                ? (p.elapsedMs - p.targetMs >= 60_000 ? t("nutriGoals.fasting.reachedSince", { time: formatDuration(p.elapsedMs - p.targetMs, false) }) : t("nutriGoals.fasting.reached"))
                : p ? t("nutriGoals.fasting.remaining", { time: formatDuration(p.remainingMs, false) }) : ""}
            </p>
            <p className="text-sm text-fg-3" suppressHydrationWarning>{t("nutriGoals.fasting.running", { time: time(new Date(active.started_at)) })}</p>
            {goalAt && <p className="text-sm text-fg-3" suppressHydrationWarning>{t("nutriGoals.fasting.goalAt", { time: time(goalAt) })}</p>}
            <div className={`flex flex-wrap gap-2 pt-2 ${compact ? "" : "justify-center"}`}>
              <Button size="sm" variant={p?.reached ? "primary" : "secondary"} loading={pending} onClick={() => run(() => endFastAction(active.id))}>{t("nutriGoals.fasting.end")}</Button>
              {!compact && editStart === null && <Button size="sm" variant="ghost" onClick={() => setEditStart(toLocalInput(active.started_at))}>{t("nutriGoals.fasting.changeStart")}</Button>}
            </div>
            {!compact && editStart !== null && (
              <div className="flex flex-wrap items-end justify-center gap-2 pt-2">
                <label className="text-sm">
                  <span className="mb-1 block text-fg-3">{t("nutriGoals.fasting.startedAt")}</span>
                  <Input type="datetime-local" value={editStart} onChange={(e) => setEditStart(e.target.value)} max={toLocalInput(new Date().toISOString())} />
                </label>
                <Button size="sm" loading={pending} onClick={() => run(() => updateFastStartAction({ id: active.id, startedAt: new Date(editStart).toISOString() }))}>{t("nutriGoals.fasting.saveStart")}</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditStart(null)}>{t("common.cancel")}</Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-fg-3">
            {last?.ended_at
              ? t("nutriGoals.fasting.lastFast", { duration: formatDuration(new Date(last.ended_at).getTime() - new Date(last.started_at).getTime(), false), target: last.target_hours })
              : t("nutriGoals.fasting.idle")}
          </p>
          <div role="radiogroup" aria-label={t("nutriGoals.fasting.protocol")} className="flex flex-wrap gap-1.5">
            {FASTING_PROTOCOLS.map((h) => (
              <button key={h} type="button" role="radio" aria-checked={hours === h && !custom} onClick={() => { setHours(h); setCustom(""); }}
                className={`min-h-11 min-w-14 rounded-lg border px-3 text-sm tabular-nums ${hours === h && !custom ? "border-gold bg-gold/15 text-fg" : "border-line text-fg-2 hover:border-gold"}`}>
                {h < 24 ? t("nutriGoals.fasting.protocolLabel", { hours: h, eat: 24 - h }) : t("nutriGoals.fasting.hours", { hours: h })}
              </button>
            ))}
          </div>
          {!compact && (
            <label className="block max-w-48 text-sm">
              <span className="mb-1 block text-fg-3">{t("nutriGoals.fasting.custom")}</span>
              <Input type="number" inputMode="decimal" min={8} max={72} step={0.5} value={custom} onChange={(e) => setCustom(e.target.value)} />
            </label>
          )}
          <Button loading={pending} onClick={() => run(() => startFastAction({ targetHours: custom ? Number(custom) : hours }))}>{t("nutriGoals.fasting.start")}</Button>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-success" : "text-warning"}`}>{t(msg.key as MessageKey)}</p>}
    </section>
  );
}
