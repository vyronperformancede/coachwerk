import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { addDays, position, progress, span, type RoadmapEntry } from "@/lib/roadmap";
import { Card, CardBody } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { intlTag } from "@/i18n/config";

const LANES: { key: string; kinds: RoadmapEntry["kind"][] }[] = [
  { key: "phases", kinds: ["phase", "training_block", "nutrition_phase"] },
  { key: "milestones", kinds: ["milestone", "goal"] },
  { key: "dates", kinds: ["checkin", "appointment"] },
  { key: "tasks", kinds: ["task", "content"] },
];

const COLORS: Record<RoadmapEntry["kind"], string> = {
  // Deckende Farben, damit die Beschriftung den WCAG-Kontrast erfüllt
  phase: "bg-gold", training_block: "bg-gold-light", nutrition_phase: "bg-success", milestone: "bg-gold", goal: "bg-success",
  checkin: "bg-info", appointment: "bg-info", task: "bg-fg-2", content: "bg-warning",
};

/** Visuelle Zeitachse der Coaching-Reise mit Fortschritt (Zeit und Meilensteine). */
export async function RoadmapTimeline({ entries, today }: { entries: RoadmapEntry[]; today: string }) {
  const { t, locale } = await getT();
  const label = (e: RoadmapEntry) => (e.source === "goal" ? t("roadmap.goalLabel", { metric: t(`progress.metrics.${e.title}` as MessageKey) }) : e.title);
  const s = span(entries);
  if (!s) return <p className="text-sm text-fg-3">{t("roadmap.empty")}</p>;
  const range = { from: s.from < today ? s.from : addDays(today, -7), to: s.to > today ? s.to : addDays(today, 7) };
  const p = progress(entries, today);
  const todayPos = position({ start: today, end: null }, range).left;
  const months: string[] = [];
  for (let d = `${range.from.slice(0, 7)}-01`; d <= range.to; d = addDays(`${d.slice(0, 7)}-01`, 32).slice(0, 7) + "-01") months.push(d);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardBody><p className="text-sm text-fg-2">{t("roadmap.timeProgress")}</p>
          <p className="text-2xl font-semibold tabular-nums">{p.time == null ? "–" : `${Math.round(p.time * 100)} %`}</p>
          <div className="mt-2 h-1.5 rounded-full bg-surface-2" role="progressbar" aria-label={t("roadmap.timeProgress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((p.time ?? 0) * 100)}>
            <div className="h-1.5 rounded-full bg-gold" style={{ width: `${Math.round((p.time ?? 0) * 100)}%` }} /></div></CardBody></Card>
        <Card><CardBody><p className="text-sm text-fg-2">{t("roadmap.milestones")}</p>
          <p className="text-2xl font-semibold tabular-nums">{p.milestonesDone} / {p.milestonesTotal}</p></CardBody></Card>
        <Card><CardBody><p className="text-sm text-fg-2">{t("roadmap.span")}</p>
          <p className="text-sm font-medium">{formatDate(s.from, locale)} – {formatDate(s.to, locale)}</p></CardBody></Card>
      </div>
      <Card className="overflow-x-auto" tabIndex={0} aria-label={t("roadmap.timeline")}>
        <div className="relative min-w-[720px] p-4" data-testid="roadmap-timeline">
          <div className="relative mb-2 h-5 text-xs text-fg-3">
            {months.map((m) => {
              const l = position({ start: m < range.from ? range.from : m, end: null }, range).left;
              return <span key={m} className="absolute" style={{ left: `${l}%` }}>{new Intl.DateTimeFormat(intlTag(locale), { month: "short", year: "2-digit" }).format(new Date(`${m}T00:00:00Z`))}</span>;
            })}
          </div>
          {LANES.map((lane) => {
            const rows = entries.filter((e) => lane.kinds.includes(e.kind));
            return (
              <div key={lane.key} className="border-t border-line py-2">
                <p className="mb-1 text-xs font-medium text-fg-2">{t(`roadmap.lanes.${lane.key}` as MessageKey)}</p>
                <div className="relative" style={{ height: `${Math.max(1, Math.min(rows.length, 8)) * 22}px` }}>
                  {rows.slice(0, 8).map((e, i) => {
                    const pos = position(e, range);
                    const point = !e.end;
                    return (
                      <span key={e.id} title={`${label(e)} · ${formatDate(e.start, locale)}${e.end ? ` – ${formatDate(e.end, locale)}` : ""}`}
                        className={cn("absolute flex h-[18px] items-center overflow-hidden whitespace-nowrap rounded px-1.5 text-[11px] text-[#080808]", COLORS[e.kind], e.status === "skipped" && "line-through", e.status === "done" && "ring-1 ring-success")}
                        style={{ left: `${pos.left}%`, top: `${i * 22}px`, width: point ? "auto" : `${pos.width}%`, maxWidth: `${100 - pos.left}%` }}>
                        {e.status === "done" ? "✓ " : ""}{label(e)}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="pointer-events-none absolute bottom-0 top-8 w-px bg-danger" style={{ left: `calc(1rem + (100% - 2rem) * ${todayPos / 100})` }} aria-hidden />
          <p className="mt-2 text-xs text-fg-3"><span className="mr-1 inline-block h-2 w-2 bg-danger align-middle" aria-hidden />{t("roadmap.today")}</p>
        </div>
      </Card>
    </div>
  );
}

/** Listenansicht (barrierearm, druckbar). */
export async function RoadmapList({ entries, actions }: { entries: RoadmapEntry[]; actions?: (e: RoadmapEntry) => React.ReactNode }) {
  const { t, locale } = await getT();
  return (
    <ul className="divide-y divide-line" data-testid="roadmap-list">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
          <span className="w-44 shrink-0 tabular-nums text-fg-3">{formatDate(e.start, locale)}{e.end ? ` – ${formatDate(e.end, locale)}` : ""}</span>
          <span className="rounded border border-line px-1.5 text-xs text-fg-2">{t(`roadmap.kinds.${e.kind}` as MessageKey)}</span>
          {e.href ? <Link href={e.href} className={cn("flex-1 hover:text-gold", e.status === "skipped" && "line-through")}>{e.source === "goal" ? t("roadmap.goalLabel", { metric: t(`progress.metrics.${e.title}` as MessageKey) }) : e.title}</Link>
            : <span className={cn("flex-1", e.status === "skipped" && "line-through")}>{e.title}</span>}
          {e.status === "done" && <span className="text-success">✓</span>}
          {actions?.(e)}
        </li>
      ))}
    </ul>
  );
}
