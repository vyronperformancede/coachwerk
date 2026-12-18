"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Hourglass, Lock, Mail, Shirt, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { clothingProgress } from "@/lib/insights/patterns";
import { createClothingGoalAction, deleteClothingGoalAction, logTryOnAction, openCapsuleAction, sealCapsuleAction } from "./actions";

type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => void;
function useRun(): [Run, boolean, string | null] {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run: Run = (fn, after) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error ?? "errors.generic");
    else { after?.(); router.refresh(); }
  });
  return [run, pending, error];
}

// ---------- N18: Kleidungs-Ziel ----------
export const CLOTHING_METRICS = ["waist", "hip", "chest", "thigh", "arm"] as const;
export type Fit = "no" | "tight" | "fits";
export interface ClothingView {
  id: string; label: string; metric: (typeof CLOTHING_METRICS)[number]; start: number; target: number;
  current: number | null; achievedAt: string | null; lastTry: { date: string; fit: Fit } | null;
}

export function ClothingCard({ goals }: { goals: ClothingView[] }) {
  const { t, locale } = useT();
  const [run, pending, error] = useRun();
  const [label, setLabel] = useState("");
  const [metric, setMetric] = useState<ClothingView["metric"]>("waist");
  const [startV, setStartV] = useState("");
  const [target, setTarget] = useState("");
  const nf = (n: number) => formatNumber(n, locale, 1);
  const k = "smart.insights.clothing";
  return (
    <Card data-testid="clothing-goal">
      <CardHeader title={<span className="flex items-center gap-2"><Shirt className="size-4 text-gold" aria-hidden />{t(`${k}.title`)}</span>} description={t(`${k}.lead`)} />
      <CardBody className="space-y-4">
        {goals.map((g) => {
          const pct = g.achievedAt ? 100 : clothingProgress(g.start, g.target, g.current);
          return (
            <div key={g.id} className="space-y-3 rounded-lg border border-line p-3" data-testid="clothing-item">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{g.label}</p>
                  <p className="text-xs text-fg-3">{t(`${k}.metrics.${g.metric}` as MessageKey)}</p>
                </div>
                <button type="button" className="rounded p-2 text-fg-3 hover:text-danger" aria-label={t(`${k}.remove`)} disabled={pending}
                  onClick={() => run(() => deleteClothingGoalAction(g.id))}><Trash2 className="size-4" aria-hidden /></button>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
              </div>
              {g.achievedAt ? <p className="text-sm font-semibold text-success" data-testid="clothing-achieved">{t(`${k}.achieved`)}</p>
                : g.current != null ? <p className="text-sm text-fg-2" data-testid="clothing-progress">{t(`${k}.progress`, { pct, current: nf(g.current), target: nf(g.target) })}</p>
                : <p className="text-sm text-fg-2">{t(`${k}.noMeasure`)}</p>}
              {g.lastTry && <p className="text-xs text-fg-3">{t(`${k}.lastTry`, { fit: t(`${k}.fit.${g.lastTry.fit}` as MessageKey), date: formatDate(g.lastTry.date, locale) })}</p>}
              {!g.achievedAt && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t(`${k}.tryOn`)}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(["no", "tight", "fits"] as const).map((f) => (
                      <Button key={f} size="sm" variant={f === "fits" ? "primary" : "secondary"} disabled={pending} data-testid={`fit-${f}`}
                        onClick={() => run(() => logTryOnAction({ id: g.id, fit: f }))}>{t(`${k}.fit.${f}` as MessageKey)}</Button>
                    ))}
                  </div>
                  <Link href="/kunde/fortschritt" className="inline-block text-xs text-gold underline-offset-2 hover:underline">{t(`${k}.measureLink`)}</Link>
                </div>
              )}
            </div>
          );
        })}
        {goals.filter((g) => !g.achievedAt).length < 5 && (
          <form className="space-y-3" data-testid="clothing-form" onSubmit={(e) => {
            e.preventDefault();
            run(() => createClothingGoalAction({ id: crypto.randomUUID(), label, metric, start: Number(startV.replace(",", ".")), target: Number(target.replace(",", ".")) }),
              () => { setLabel(""); setStartV(""); setTarget(""); });
          }}>
            <label className="block space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.label`)}</span>
              <Input value={label} maxLength={80} required placeholder={t(`${k}.labelPlaceholder`)} onChange={(e) => setLabel(e.target.value)} data-testid="clothing-label" /></label>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.metric`)}</span>
                <Select value={metric} onChange={(e) => setMetric(e.target.value as ClothingView["metric"])}>
                  {CLOTHING_METRICS.map((m) => <option key={m} value={m}>{t(`${k}.metrics.${m}` as MessageKey)}</option>)}
                </Select></label>
              <label className="space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.start`)}</span>
                <Input inputMode="decimal" value={startV} required onChange={(e) => setStartV(e.target.value)} data-testid="clothing-start" /></label>
              <label className="space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.target`)}</span>
                <Input inputMode="decimal" value={target} required onChange={(e) => setTarget(e.target.value)} data-testid="clothing-target" /></label>
            </div>
            {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
            <Button type="submit" className="w-full" disabled={pending} data-testid="clothing-save">{t(`${k}.save`)}</Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

// ---------- N11: Zeitkapsel ----------
export interface CapsuleView { id: string; openOn: string; createdAt: string; openedAt: string | null; message: string | null; thenKg: number | null }
const WEEKS = [4, 8, 12, 26, 52] as const;

export function CapsuleCard({ capsules, today, nowKg }: { capsules: CapsuleView[]; today: string; nowKg: number | null }) {
  const { t, locale } = useT();
  const [run, pending, error] = useRun();
  const [message, setMessage] = useState("");
  const [weeks, setWeeks] = useState<(typeof WEEKS)[number]>(12);
  const nf = (n: number) => formatNumber(n, locale, 1);
  const k = "smart.insights.capsule";
  const ready = capsules.filter((c) => !c.openedAt && c.openOn <= today);
  const sealed = capsules.filter((c) => !c.openedAt && c.openOn > today);
  const opened = capsules.filter((c) => c.openedAt).reverse();
  return (
    <Card data-testid="time-capsule">
      <CardHeader title={<span className="flex items-center gap-2"><Hourglass className="size-4 text-gold" aria-hidden />{t(`${k}.title`)}</span>} description={t(`${k}.lead`)} />
      <CardBody className="space-y-4">
        {ready.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-gold/60 bg-gold/5 p-3" data-testid="capsule-ready">
            <p className="flex items-center gap-2 text-sm font-medium"><Mail className="size-4 text-gold" aria-hidden />{t(`${k}.ready`)}</p>
            <Button size="sm" disabled={pending} onClick={() => run(() => openCapsuleAction(c.id))} data-testid="capsule-open">{t(`${k}.open`)}</Button>
          </div>
        ))}
        {opened.map((c) => (
          <blockquote key={c.id} className="space-y-2 rounded-lg border border-line bg-surface-2 p-3" data-testid="capsule-opened">
            <p className="text-xs text-fg-3">{t(`${k}.written`, { date: formatDate(c.createdAt.slice(0, 10), locale) })}</p>
            <p className="whitespace-pre-line text-sm">{c.message}</p>
            {c.thenKg != null && nowKg != null && <p className="text-xs text-fg-2">{t(`${k}.then`, { kg: nf(c.thenKg), now: nf(nowKg) })}</p>}
          </blockquote>
        ))}
        {sealed.length > 0 && (
          <ul className="space-y-1">
            {sealed.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm text-fg-2" data-testid="capsule-sealed">
                <Lock className="size-4 text-gold" aria-hidden />{t(`${k}.sealed`, { date: formatDate(c.openOn, locale) })}
              </li>
            ))}
          </ul>
        )}
        {!capsules.length && <p className="text-sm text-fg-2">{t(`${k}.empty`)}</p>}
        <form className="space-y-3 border-t border-line pt-4" data-testid="capsule-form" onSubmit={(e) => {
          e.preventDefault();
          run(() => sealCapsuleAction({ id: crypto.randomUUID(), message, weeks }), () => setMessage(""));
        }}>
          <label className="block space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.message`)}</span>
            <Textarea rows={4} maxLength={2000} required value={message} placeholder={t(`${k}.placeholder`)} onChange={(e) => setMessage(e.target.value)} data-testid="capsule-message" /></label>
          <fieldset>
            <legend className="mb-1 text-sm text-fg-2">{t(`${k}.openIn`)}</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKS.map((w) => (
                <button key={w} type="button" aria-pressed={weeks === w} onClick={() => setWeeks(w)} data-testid={`capsule-weeks-${w}`}
                  className={cn("min-h-10 rounded-full border px-3 text-sm", weeks === w ? "border-gold bg-gold/10 text-fg" : "border-line text-fg-2")}>
                  {t(`${k}.weeks`, { n: w })}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-fg-3">{t(`${k}.privacy`)}</p>
          {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
          <Button type="submit" className="w-full" disabled={pending} data-testid="capsule-seal">{t(`${k}.seal`)}</Button>
        </form>
      </CardBody>
    </Card>
  );
}
