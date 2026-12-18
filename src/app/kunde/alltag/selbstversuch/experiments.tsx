"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { EXPERIMENT_METRICS, type ExperimentMetric, type ExperimentResult } from "@/lib/everyday/everyday";
import { createExperimentAction, deleteExperimentAction } from "../actions";

export interface ExperimentRow { id: string; title: string; change_text: string | null; metric: ExperimentMetric; start_date: string; days: number; result: ExperimentResult }

export function NewExperiment({ today }: { today: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState({ title: "", change: "", metric: "energy" as ExperimentMetric, start: today, days: 14 });
  const [error, setError] = useState<string | null>(null);
  const submit = () => start(async () => {
    setError(null);
    const r = await createExperimentAction(f);
    if (!r.ok) { setError(r.error); return; }
    setF({ ...f, title: "", change: "" });
    router.refresh();
  });
  return (
    <Card data-testid="experiment-new">
      <CardHeader title={t("everyday.experiment.new")} />
      <CardBody>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="block text-sm"><span className="mb-1 block text-fg-2">{t("everyday.experiment.name")}</span>
            <Input value={f.title} required maxLength={80} placeholder={t("everyday.experiment.namePlaceholder")} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </label>
          <label className="block text-sm"><span className="mb-1 block text-fg-2">{t("everyday.experiment.change")}</span>
            <Input value={f.change} maxLength={300} onChange={(e) => setF({ ...f, change: e.target.value })} />
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.experiment.metric")}</span>
              <Select value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value as ExperimentMetric })}>
                {EXPERIMENT_METRICS.map((m) => <option key={m} value={m}>{t(`everyday.experiment.metrics.${m}` as MessageKey)}</option>)}
              </Select>
            </label>
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.experiment.start")}</span>
              <Input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
            </label>
            <label className="text-sm"><span className="mb-1 block text-fg-2">{t("everyday.experiment.days")}</span>
              <Select value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}>
                {[7, 14, 21, 28].map((n) => <option key={n} value={n}>{t("everyday.experiment.daysOption", { n })}</option>)}
              </Select>
            </label>
          </div>
          <Button type="submit" loading={pending}>{t("everyday.experiment.create")}</Button>
          {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
        </form>
      </CardBody>
    </Card>
  );
}

const TONE = { better: "text-success", worse: "text-danger", changed: "text-gold", same: "text-fg-2", tooFew: "text-fg-3", running: "text-fg-2" } as const;

export function ExperimentList({ rows }: { rows: ExperimentRow[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!rows.length) return <p className="text-sm text-fg-2">{t("everyday.experiment.empty")}</p>;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", timeZone: "UTC" });
  const num = (v: number | null) => (v == null ? "–" : v.toLocaleString(locale));
  return (
    <div className="space-y-3" data-testid="experiment-list">
      {rows.map((r) => {
        const unit = t(`everyday.experiment.units.${r.metric}` as MessageKey);
        const res = r.result;
        const sign = (n: number | null) => (n == null ? "" : n > 0 ? `+${n.toLocaleString(locale)}` : n.toLocaleString(locale));
        return (
          <Card key={r.id}>
            <CardBody className="space-y-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{r.title}</p>
                  {r.change_text && <p className="break-words text-sm text-fg-2">{r.change_text}</p>}
                  <p className="mt-0.5 text-xs text-fg-3">{t(`everyday.experiment.metrics.${r.metric}` as MessageKey)} · {fmt(r.start_date)}–{fmt(res.testEnd)} · {t("everyday.experiment.progress", { n: res.daysDone, total: r.days })}</p>
                </div>
                <Button size="sm" variant="ghost" aria-label={`${t("everyday.experiment.remove")}: ${r.title}`} disabled={pending}
                  onClick={() => start(async () => { const x = await deleteExperimentAction(r.id); if (x.ok) router.refresh(); })}>
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([["before", res.base], ["during", res.test]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line p-3">
                    <p className="text-xs text-fg-3">{t(`everyday.experiment.${k}` as MessageKey)}</p>
                    <p className="text-xl font-semibold tabular-nums">{num(v.avg)} <span className="text-sm font-normal text-fg-2">{unit}</span></p>
                    <p className="text-xs text-fg-3">{t("everyday.experiment.values", { n: v.n })}</p>
                  </div>
                ))}
              </div>
              <p className={cn("text-sm", TONE[res.verdict])}>{t(`everyday.experiment.verdicts.${res.verdict}` as MessageKey, { diff: `${sign(res.diff)} ${unit}`, pct: sign(res.pct) })}</p>
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
