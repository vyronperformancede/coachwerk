import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { comparison, type AssessmentTest, type Trend } from "@/lib/assessments";
import { cn } from "@/components/ui/cn";

export interface AssessmentSession { id: string; title: string; date: string; tests: AssessmentTest[]; results: Record<string, number | null> }

const tone = (tr: Trend) => (tr === "better" ? "text-success" : tr === "worse" ? "text-warning" : "text-fg-3");

/** Vergleichstabelle aller Termine. Veränderungen werden nur als Richtung zur Zielvorgabe des Tests gezeigt – keine Bewertung. */
export async function AssessmentComparison({ sessions, selected }: { sessions: AssessmentSession[]; selected?: string }) {
  const { t, locale } = await getT();
  if (!sessions.length) return <p className="px-5 py-4 text-sm text-fg-3">{t("assessments.noAssessments")}</p>;
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  // Tests aus allen Terminen (neueste Beschreibung gewinnt), Reihenfolge nach erstem Auftreten
  const tests = new Map<string, AssessmentTest>();
  for (const s of [...ordered].reverse()) for (const test of s.tests) if (!tests.has(test.key)) tests.set(test.key, test);
  const rows = comparison([...tests.values()], ordered).filter((r) => r.values.some((v) => v.value != null));
  const fmt = (n: number) => formatNumber(n, locale, Number.isInteger(n) ? 0 : 1);
  if (!rows.length) return <p className="px-5 py-4 text-sm text-fg-3">{t("assessments.noResults")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm" data-testid="assessment-comparison">
        <caption className="sr-only">{t("assessments.comparison")}</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-fg-3">
            <th scope="col" className="px-5 py-2 font-medium">{t("assessments.test")}</th>
            {ordered.map((s) => <th key={s.id} scope="col" className={cn("px-3 py-2 text-right font-medium tabular-nums", s.id === selected && "text-gold")}>{formatDate(s.date, locale)}</th>)}
            <th scope="col" className="px-5 py-2 text-right font-medium">{t("assessments.total")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.test.key}>
              <th scope="row" className="px-5 py-2 text-left font-normal">
                {r.test.label} <span className="text-xs text-fg-3">({t(`assessments.units.${r.test.unit}` as MessageKey)})</span>
              </th>
              {r.values.map((v, i) => (
                <td key={ordered[i].id} className="px-3 py-2 text-right tabular-nums">
                  {v.value == null ? <span className="text-fg-3">–</span> : <>
                    {fmt(v.value)}
                    {v.delta != null && v.delta !== 0 && <span className={cn("ml-1 text-xs", tone(v.trend))}>{v.delta > 0 ? "+" : ""}{fmt(v.delta)}</span>}
                  </>}
                </td>
              ))}
              <td className={cn("px-5 py-2 text-right tabular-nums", tone(r.total?.trend ?? null))}>
                {r.total ? `${r.total.delta > 0 ? "+" : ""}${fmt(r.total.delta)}` : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-5 py-2 text-xs text-fg-3">{t("assessments.trendHint")}</p>
    </div>
  );
}
