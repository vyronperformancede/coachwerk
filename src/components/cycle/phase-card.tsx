import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarHeart } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { CyclePhase, PhaseInfo } from "@/lib/cycle/phase";
import type { CycleState } from "@/server/cycle-sync";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";

const PHASE_COLORS: Record<CyclePhase, string> = {
  menstrual: "bg-danger/60",
  follicular: "bg-gold-light/50",
  ovulatory: "bg-gold",
  luteal: "bg-info/45",
};

/** Waagrechte Leiste mit den geschätzten Phasen und einer Markierung für heute. */
export function PhaseBar({ info, label, todayLabel, names }: { info: PhaseInfo; label: string; todayLabel: string; names: Record<CyclePhase, string> }) {
  const total = Math.max(info.cycleLength, info.cycleDay);
  const pos = Math.min(100, ((info.cycleDay - 0.5) / total) * 100);
  return (
    <figure className="space-y-2" aria-label={label} data-testid="cycle-phase-bar">
      <div className="relative pt-5">
        <div className="flex h-3 overflow-hidden rounded-full border border-line">
          {info.boundaries.map((b) => (
            <div key={b.phase} className={PHASE_COLORS[b.phase]} style={{ width: `${((b.to - b.from + 1) / total) * 100}%` }} title={`${names[b.phase]} · ${b.from}–${b.to}`} />
          ))}
          {total > info.cycleLength && <div className={PHASE_COLORS.luteal} style={{ width: `${((total - info.cycleLength) / total) * 100}%` }} />}
        </div>
        <div className="absolute top-0 -translate-x-1/2 text-[10px] font-semibold text-gold" style={{ left: `${pos}%` }}>
          <span className="block whitespace-nowrap">{todayLabel}</span>
          <span className="mx-auto mt-0.5 block h-5 w-0.5 rounded bg-fg" aria-hidden />
        </div>
      </div>
      <figcaption className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-3">
        {info.boundaries.map((b) => (
          <span key={b.phase} className="inline-flex items-center gap-1"><span className={cn("size-2.5 rounded-full", PHASE_COLORS[b.phase])} aria-hidden />{names[b.phase]}</span>
        ))}
      </figcaption>
    </figure>
  );
}

/**
 * Heutige Zyklusphase mit Hinweis fürs Training. `variant="compact"` für Training/Startseite,
 * `"full"` für die Zyklusseite und die (freigegebene) Coach-Ansicht.
 */
export async function CyclePhaseCard({ state, variant = "full", actions, audience = "self" }: {
  state: CycleState; variant?: "full" | "compact"; actions?: ReactNode; audience?: "self" | "coach";
}) {
  const { t, locale } = await getT();
  const { info, advice } = state;
  const names = { menstrual: t("cycleSync.phases.menstrual"), follicular: t("cycleSync.phases.follicular"), ovulatory: t("cycleSync.phases.ovulatory"), luteal: t("cycleSync.phases.luteal") };
  const title = info.status === "ok" ? names[info.phase] : t("cycleSync.title");
  const lateLuteal = info.status === "ok" && info.phase === "luteal" && info.cycleDay > info.cycleLength - 5;
  const tip = info.status === "ok" ? t(lateLuteal ? "cycleSync.tips.lateLuteal" : `cycleSync.tips.${info.phase}`) : null;
  return (
    <Card data-testid="cycle-phase-card">
      <CardHeader
        title={<span className="inline-flex items-center gap-2"><CalendarHeart className="size-4 text-gold" aria-hidden />{title}</span>}
        description={info.status === "ok" ? t("cycleSync.dayOf", { day: info.cycleDay, length: info.cycleLength }) : undefined}
        action={variant === "compact" && audience === "self" ? <Link href="/kunde/zyklus" className="inline-flex min-h-11 items-center text-sm text-gold">{t("cycleSync.openCycle")}</Link> : undefined}
      />
      <CardBody className="space-y-3 text-sm">
        {info.status !== "ok" ? (
          <p className="text-fg-2">{t(`cycleSync.status.${info.status}`)}</p>
        ) : (
          <>
            {variant === "full" && <PhaseBar info={info} label={t("cycleSync.bar")} todayLabel={t("cycleSync.todayMarker")} names={names} />}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={advice.intensity === "push" ? "gold" : "neutral"}>{t("cycleSync.intensityLabel", { level: t(`cycleSync.intensity.${advice.intensity}`) })}</Badge>
              {advice.kcalDelta > 0 && <Badge tone="neutral">{t("cycleSync.kcalChip", { kcal: advice.kcalDelta })}</Badge>}
            </div>
            {tip && <p className="text-fg-2">{tip}</p>}
            {variant === "full" && (
              <p className="text-xs text-fg-3">
                {t("cycleSync.nextPeriod", { date: formatDate(info.nextPeriod, locale) })} · {info.measuredCycles > 0 ? t("cycleSync.basisMeasured", { count: info.measuredCycles }) : t("cycleSync.basisSetting")}
              </p>
            )}
          </>
        )}
        {advice.byWellbeing && <Alert tone="info">{t("cycleSync.byWellbeing")}</Alert>}
        {actions}
      </CardBody>
    </Card>
  );
}
