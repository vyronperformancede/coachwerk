"use client";

import { useEffect, useState } from "react";
import { Gauge } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { capacity } from "@/lib/coach-insights";

const KEY = "cw-capacity";
const DEFAULTS = { perCheckin: 12, perMessage: 2, perClient: 10, hours: 20 };
type Assumptions = typeof DEFAULTS;

/** N19: Auslastung aus echten Kennzahlen + eigenen Annahmen (nur im Browser gespeichert). */
export function CapacityPlanner({ stats }: { stats: { activeClients: number; checkinsPerWeek: number; messagesPerWeek: number } }) {
  const { t, locale } = useT();
  const [a, setA] = useState<Assumptions>(DEFAULTS);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // Gespeicherte Annahmen erst nach dem ersten Rendern übernehmen (kein Hydrationsfehler)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved && typeof saved === "object") setA({ ...DEFAULTS, ...saved });
    } catch { /* ignorieren */ }
  }, []);
  const set = (k: keyof Assumptions, v: string) => {
    const n = Math.max(0, Math.min(k === "hours" ? 80 : 120, Number(v.replace(",", ".")) || 0));
    const next = { ...a, [k]: n };
    setA(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const r = capacity({ ...stats, minutesPerCheckin: a.perCheckin, minutesPerMessage: a.perMessage, minutesPerClient: a.perClient, hoursAvailable: a.hours });
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);
  const k = "smart.coach.capacity";
  const bar = Math.min(100, r.loadPct);
  return (
    <Card data-testid="capacity-planner">
      <CardHeader title={<span className="flex items-center gap-2"><Gauge className="size-4 text-gold" aria-hidden />{t(`${k}.title`)}</span>} description={t(`${k}.lead`)} />
      <CardBody className="space-y-4">
        <dl className="grid grid-cols-3 gap-3 text-center">
          {([["clients", stats.activeClients], ["checkins", stats.checkinsPerWeek], ["messages", stats.messagesPerWeek]] as const).map(([key, v]) => (
            <div key={key} className="rounded-lg bg-surface-2 p-3"><dt className="text-xs text-fg-3">{t(`${k}.${key}`)}</dt><dd className="text-xl font-semibold">{nf(v, 1)}</dd></div>
          ))}
        </dl>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["perCheckin", "perMessage", "perClient", "hours"] as const).map((key) => (
            <label key={key} className="space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.${key}`)}</span>
              <Input inputMode="decimal" value={String(a[key])} onChange={(e) => set(key, e.target.value)} data-testid={`capacity-${key}`} /></label>
          ))}
        </div>
        <div className="space-y-2" data-testid="capacity-result">
          <div className="h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={r.loadPct} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn("h-full rounded-full", r.level === "over" ? "bg-danger" : r.level === "high" ? "bg-warning" : "bg-gold")} style={{ width: `${bar}%` }} />
          </div>
          <p className="font-medium">{t(`${k}.used`, { hours: nf(r.hoursUsed, 1), available: nf(a.hours), pct: r.loadPct })}</p>
          <p className="text-sm text-fg-2">{t(`${k}.perClientResult`, { min: r.perClientMin })} · {t(`${k}.free`, { n: r.freeClients })}</p>
          <p className={cn("text-sm", r.level === "over" ? "text-danger" : r.level === "high" ? "text-warning" : "text-success")} data-testid={`capacity-${r.level}`}>{t(`${k}.${r.level}`)}</p>
          <p className="text-xs text-fg-3">{t(`${k}.saved`)}</p>
        </div>
      </CardBody>
    </Card>
  );
}
