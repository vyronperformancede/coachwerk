"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bandage, Flame } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatNumber } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { LIMIT_AREAS, MUSCLES, type LimitArea, type Muscle, type SorenessLevels } from "@/lib/compass/training";
import { saveLimitsAction, saveSorenessAction } from "./actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okKey: MessageKey) => start(async () => {
    setMsg(null);
    const r = await fn();
    setMsg(r.ok ? { ok: true, text: okKey } : { ok: false, text: r.error ?? "errors.generic" });
    if (r.ok) router.refresh();
  });
  return { run, pending, msg };
}

const LEVEL_STYLE = ["border-line text-fg-2", "border-gold/40 bg-gold/10 text-fg", "border-warning/60 bg-warning/15 text-fg", "border-danger/60 bg-danger/20 text-fg"];

export function SorenessCard({ initial, learned }: { initial: SorenessLevels; learned: { exerciseId: string; name: string; muscle: Muscle; avg: number; count: number }[] }) {
  const { t, locale } = useT();
  const [levels, setLevels] = useState<SorenessLevels>(initial);
  const { run, pending, msg } = useRun();
  const cycle = (m: Muscle) => setLevels((l) => {
    const next = (((l[m] ?? 0) + 1) % 4) as 0 | 1 | 2 | 3;
    const copy = { ...l };
    if (next === 0) delete copy[m]; else copy[m] = next;
    return copy;
  });
  return (
    <Card data-testid="compass-soreness">
      <CardHeader title={<span className="flex items-center gap-2"><Flame className="size-4 text-gold" aria-hidden />{t("compass.soreness.title")}</span>} description={t("compass.soreness.lead")} />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {MUSCLES.map((m) => {
            const lv = levels[m] ?? 0;
            return (
              <button key={m} type="button" data-testid={`sore-${m}`} onClick={() => cycle(m)}
                className={cn("rounded-full border px-3 py-1.5 text-sm transition", LEVEL_STYLE[lv])}
                aria-label={`${t(`training.muscles.${m}` as MessageKey)}: ${t(`compass.soreness.levels.${lv}` as MessageKey)}`}>
                {t(`training.muscles.${m}` as MessageKey)}{lv > 0 && <span className="ml-1.5 text-xs font-semibold">{"●".repeat(lv)}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" disabled={pending} data-testid="sore-save" onClick={() => run(() => saveSorenessAction({ levels }), "compass.soreness.saved")}>{t("compass.soreness.save")}</Button>
          {msg && <span className={cn("text-sm", msg.ok ? "text-success" : "text-danger")} role="status">{t(msg.text as MessageKey)}</span>}
        </div>
        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">{t("compass.soreness.learnedTitle")}</h3>
          <p className="text-xs text-fg-3">{t("compass.soreness.learnedLead")}</p>
          {learned.length ? (
            <ul className="space-y-2.5" data-testid="sore-learned">
              {learned.slice(0, 8).map((x) => (
                <li key={x.exerciseId} className="text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{x.name} <span className="text-xs text-fg-3">· {t(`training.muscles.${x.muscle}` as MessageKey)}</span></span>
                    <span className="shrink-0 text-xs text-fg-2">{t("compass.soreness.learnedItem", { avg: formatNumber(x.avg, locale, 1), n: x.count })}</span>
                  </div>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full bg-gold" style={{ width: `${(x.avg / 3) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-fg-2">{t("compass.soreness.learnedEmpty")}</p>}
        </div>
      </CardBody>
    </Card>
  );
}

export function LimitsCard({ initial }: { initial: { areas: LimitArea[]; note: string } }) {
  const { t } = useT();
  const [areas, setAreas] = useState<LimitArea[]>(initial.areas);
  const [note, setNote] = useState(initial.note);
  const { run, pending, msg } = useRun();
  const toggle = (a: LimitArea) => setAreas((l) => (l.includes(a) ? l.filter((x) => x !== a) : [...l, a]));
  return (
    <Card data-testid="compass-limits">
      <CardHeader title={<span className="flex items-center gap-2"><Bandage className="size-4 text-gold" aria-hidden />{t("compass.limits.title")}</span>} description={t("compass.limits.lead")} />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {LIMIT_AREAS.map((a) => (
            <button key={a} type="button" aria-pressed={areas.includes(a)} data-testid={`limit-${a}`} onClick={() => toggle(a)}
              className={cn("rounded-full border px-3 py-1.5 text-sm transition", areas.includes(a) ? "border-warning/60 bg-warning/15 text-fg" : "border-line text-fg-2")}>
              {t(`compass.limits.areas.${a}` as MessageKey)}
            </button>
          ))}
        </div>
        <label className="block space-y-1 text-sm">
          <span className="text-fg-2">{t("compass.limits.note")}</span>
          <Input value={note} maxLength={300} placeholder={t("compass.limits.notePlaceholder")} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" disabled={pending} data-testid="limits-save" onClick={() => run(() => saveLimitsAction({ areas, note }), "compass.limits.saved")}>{t("compass.limits.save")}</Button>
          {msg && <span className={cn("text-sm", msg.ok ? "text-success" : "text-danger")} role="status">{t(msg.text as MessageKey)}</span>}
        </div>
        <p className="text-xs text-fg-3">{t("compass.limits.disclaimer")}</p>
      </CardBody>
    </Card>
  );
}
