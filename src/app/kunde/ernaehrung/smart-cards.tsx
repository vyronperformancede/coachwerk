"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarOff, Eye, PiggyBank } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import {
  EYEBALL_KEY, EYEBALL_LOG_KEY, EYEBALL_LOG_MAX, eyeballStats, PAUSE_MAX_DAYS, PAUSE_MODES,
  type EyeballEntry, type PauseMode, type TrackingPause, type WeekBank, weekdayOf,
} from "@/lib/nutrition/smart";
import { endTrackingPauseAction, saveTrackingPauseAction } from "./actions";

/** N4: Wochen-Kalorienkonto unter dem Tagebuch. */
export function WeekBankCard({ bank, goal, weekDone, hasPause, dates, today, todayMacros, boosted }: {
  bank: WeekBank; goal: number; weekDone: boolean; hasPause: boolean; dates: string[]; today: string;
  todayMacros: { protein_g: number | null; carbs_g: number | null; fat_g: number | null } | null; boosted: boolean;
}) {
  const { t, locale } = useT();
  const nf = (n: number) => formatNumber(n, locale);
  const tone = bank.balance > 0 ? "text-success" : bank.balance < 0 ? "text-warning" : "text-fg";
  const max = Math.max(1, ...bank.perDayBalance.map((v) => Math.abs(v ?? 0)));
  return (
    <Card className="space-y-3 p-4" data-testid="week-bank">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold"><PiggyBank className="size-4 text-gold" aria-hidden />{t("smart.nutrition.bank.title")}</p>
          <p className="text-xs text-fg-3">{t("smart.nutrition.bank.budget", { kcal: nf(bank.budget) })}</p>
        </div>
        <p className={cn("shrink-0 text-right text-lg font-semibold tabular-nums", tone)} data-testid="week-bank-balance">
          {bank.balance > 0 ? t("smart.nutrition.bank.plus", { kcal: nf(bank.balance) })
            : bank.balance < 0 ? t("smart.nutrition.bank.minus", { kcal: nf(-bank.balance) }) : t("smart.nutrition.bank.zero")}
        </p>
      </div>
      {/* Abweichung je Wochentag: Balken nach oben = gespart, nach unten = darüber */}
      <div className="grid grid-cols-7 gap-1" aria-hidden>
        {dates.map((date, i) => {
          const v = bank.perDayBalance[i];
          const target = bank.targets[i];
          const h = v == null ? 0 : Math.max(4, Math.round((Math.abs(v) / max) * 24));
          return (
            <div key={date} className="flex flex-col items-center gap-1">
              <div className="flex h-12 w-full flex-col justify-center">
                <div className="flex h-6 items-end justify-center">{v != null && v > 0 && <span className="w-3 rounded-t bg-success/70" style={{ height: h }} />}</div>
                <div className="h-px w-full bg-line" />
                <div className="flex h-6 items-start justify-center">{v != null && v < 0 && <span className="w-3 rounded-b bg-warning/70" style={{ height: h }} />}</div>
              </div>
              <span className={cn("text-[10px]", date === today ? "font-semibold text-gold" : "text-fg-3")}>{t(`training.weekdaysShort.${weekdayOf(date)}` as MessageKey)}</span>
              {/* Ziel der offenen Tage (Vorschlag); abgeschlossene Tage zeigen nur ihren Balken */}
              <span className="text-[10px] tabular-nums text-fg-2" data-testid="week-bank-target">{date >= today && target != null && !weekDone ? nf(target) : "\u00a0"}</span>
            </div>
          );
        })}
      </div>
      {weekDone ? <p className="text-sm text-fg-2">{t("smart.nutrition.bank.done")}</p> : bank.perDay != null && (
        <p className="text-sm font-medium" data-testid="week-bank-per-day">
          {todayMacros && todayMacros.protein_g != null && todayMacros.carbs_g != null && todayMacros.fat_g != null
            ? t("smart.nutrition.bank.todayMacros", { kcal: nf(bank.perDay), p: nf(todayMacros.protein_g), c: nf(todayMacros.carbs_g), f: nf(todayMacros.fat_g) })
            : !bank.even ? t("smart.nutrition.bank.today", { kcal: nf(bank.perDay) })
            : bank.daysLeft === 1 ? t("smart.nutrition.bank.perDayOne", { kcal: nf(bank.perDay) }) : t("smart.nutrition.bank.perDay", { n: bank.daysLeft, kcal: nf(bank.perDay) })}
          {bank.perDay !== goal && <span className="font-normal text-fg-3"> ({bank.perDay > goal ? "+" : "−"}{nf(Math.abs(bank.perDay - goal))})</span>}
        </p>
      )}
      <p className="text-xs text-fg-3">
        {[t("smart.nutrition.bank.lead"), boosted ? t("smart.nutrition.bank.leadBoost") : "", bank.capped ? t("smart.nutrition.bank.capped") : "", bank.missing ? t("smart.nutrition.bank.missing", { n: bank.missing }) : "", hasPause ? t("smart.nutrition.bank.paused") : ""].filter(Boolean).join(" ")}
      </p>
      <Link href="/kunde/ernaehrung/einstellungen#wochenkonto" className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-2 hover:underline" data-testid="week-bank-settings-link">
        {t("smart.nutrition.bank.settingsLink")}
      </Link>
    </Card>
  );
}

const plusDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** N12: Tracking-Pause mit Plan – Hinweis während der Pause, sonst Formular zum Planen. */
export function PauseCard({ pause, today, date }: { pause: TrackingPause | null; today: string; date: string }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState(plusDays(today, 6));
  const [mode, setMode] = useState<PauseMode>("maintain");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error ?? "errors.generic"); else router.refresh();
  });

  if (pause && pause.until >= today) {
    const active = date >= pause.from && date <= pause.until;
    const m = `smart.nutrition.pause.modes.${pause.mode}` as const;
    return (
      <Alert tone={active ? "success" : "info"}>
        <div className="space-y-2" data-testid="tracking-pause">
          <p className="font-medium">
            {pause.from <= today
              ? t("smart.nutrition.pause.active", { date: formatDate(pause.until, locale) })
              : t("smart.nutrition.pause.planned", { from: formatDate(pause.from, locale), until: formatDate(pause.until, locale) })}
          </p>
          <p className="text-sm"><span className="font-medium">{t(`${m}.title` as MessageKey)}:</span> {t(`${m}.text` as MessageKey)}</p>
          <p className="text-xs text-fg-3">{t("smart.nutrition.pause.welcome")}</p>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(endTrackingPauseAction)} data-testid="pause-end">
            {pause.from <= today ? t("smart.nutrition.pause.end") : t("smart.nutrition.pause.remove")}
          </Button>
        </div>
      </Alert>
    );
  }

  return (
    <details className="group rounded-xl border border-line bg-surface" data-testid="tracking-pause-form">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <CalendarOff className="size-4 text-gold" aria-hidden />{t("smart.nutrition.pause.title")}
      </summary>
      <form className="space-y-3 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); run(() => saveTrackingPauseAction({ from, until, mode })); }}>
        <p className="text-sm text-fg-2">{t("smart.nutrition.pause.lead")}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1 text-sm"><span className="text-fg-2">{t("smart.nutrition.pause.from")}</span>
            <Input type="date" value={from} min={today} required onChange={(e) => { setFrom(e.target.value); if (until < e.target.value) setUntil(e.target.value); }} /></label>
          <label className="space-y-1 text-sm"><span className="text-fg-2">{t("smart.nutrition.pause.until")}</span>
            <Input type="date" value={until} min={from} max={plusDays(from, PAUSE_MAX_DAYS - 1)} required onChange={(e) => setUntil(e.target.value)} /></label>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm text-fg-2">{t("smart.nutrition.pause.mode")}</legend>
          {PAUSE_MODES.map((m) => (
            <label key={m} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3", mode === m ? "border-gold bg-gold/5" : "border-line")}>
              <input type="radio" name="pause-mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="mt-1 accent-[var(--color-gold)]" />
              <span><span className="block text-sm font-medium">{t(`smart.nutrition.pause.modes.${m}.title` as MessageKey)}</span>
                <span className="block text-xs text-fg-3">{t(`smart.nutrition.pause.modes.${m}.text` as MessageKey)}</span></span>
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-fg-3">{t("smart.nutrition.pause.maxDays")}</p>
        {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
        <Button type="submit" className="w-full" disabled={pending} data-testid="pause-save">{t("smart.nutrition.pause.start")}</Button>
      </form>
    </details>
  );
}

// ---------- N10: Augenmaß-Training ----------
export const readEyeballLog = (): EyeballEntry[] => {
  try { const v = JSON.parse(window.localStorage.getItem(EYEBALL_LOG_KEY) ?? "[]") as unknown; return Array.isArray(v) ? (v as EyeballEntry[]) : []; } catch { return []; }
};
export const addEyeballEntry = (e: EyeballEntry) => {
  const list = [...readEyeballLog(), e].slice(-EYEBALL_LOG_MAX);
  window.localStorage.setItem(EYEBALL_LOG_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event("cw-eyeball"));
};

/** Ob der Augenmaß-Modus auf diesem Gerät an ist (Kalorien erst nach der Schätzung zeigen). */
export function useEyeballMode(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(window.localStorage.getItem(EYEBALL_KEY) === "1");
    read();
    window.addEventListener("cw-eyeball", read);
    return () => window.removeEventListener("cw-eyeball", read);
  }, []);
  const set = (v: boolean) => {
    if (v) window.localStorage.setItem(EYEBALL_KEY, "1"); else window.localStorage.removeItem(EYEBALL_KEY);
    window.dispatchEvent(new Event("cw-eyeball"));
  };
  return [on, set];
}

export function EyeballCard() {
  const { t } = useT();
  const [on, setOn] = useEyeballMode();
  const [log, setLog] = useState<EyeballEntry[]>([]);
  useEffect(() => {
    const read = () => setLog(readEyeballLog());
    read();
    window.addEventListener("cw-eyeball", read);
    return () => window.removeEventListener("cw-eyeball", read);
  }, []);
  const s = eyeballStats(log);
  return (
    <Card className="space-y-2 p-4" data-testid="eyeball-card">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold"><Eye className="size-4 text-gold" aria-hidden />{t("smart.nutrition.eyeball.title")}</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <span className="text-fg-2">{t("smart.nutrition.eyeball.toggle")}</span>
          <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-[var(--color-gold)]" data-testid="eyeball-toggle" />
        </label>
      </div>
      <p className="text-xs text-fg-3">{t("smart.nutrition.eyeball.lead")}</p>
      {s ? (
        <div className="space-y-1 text-sm" data-testid="eyeball-stats">
          <p>{t("smart.nutrition.eyeball.stats", { count: s.count, pct: s.avgError, hits: s.hits })}</p>
          {s.earlyError != null && s.recentError != null && <p className="text-fg-2">{t("smart.nutrition.eyeball.trend", { early: s.earlyError, recent: s.recentError })}</p>}
          <button type="button" className="text-xs text-fg-3 underline" onClick={() => { window.localStorage.removeItem(EYEBALL_LOG_KEY); window.dispatchEvent(new Event("cw-eyeball")); }}>
            {t("smart.nutrition.eyeball.reset")}
          </button>
        </div>
      ) : <p className="text-sm text-fg-2">{t("smart.nutrition.eyeball.empty")}</p>}
    </Card>
  );
}
