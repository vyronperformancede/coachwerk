import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { contentLocale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { PrintLogo } from "@/components/brand/logo";
import type { ClientReportData } from "@/server/reporting";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, StatCard } from "@/components/ui/feedback";
import { PrintButton } from "./print-button";
import { PeriodPicker } from "./period-picker";

/** Kundenbericht (Wochen-, Monats-, Abschlussbericht) – druckoptimiert, PDF über die Browser-Druckfunktion. */
export async function ClientReport({ report, name, basePath, period, progressPath, title, sections, picker = true, children }: {
  report: ClientReportData | null; name: string; basePath: string; title: string; progressPath: string;
  period: { preset: string; from: string; to: string; today: string };
  /** Optional: nur diese Abschnitte (training, progress, checkins, habits, nutrition, activities) */
  sections?: readonly string[];
  picker?: boolean;
  children?: React.ReactNode;
}) {
  const show = (k: string) => !sections || sections.includes(k);
  const { t, locale } = await getT();
  const n = (v: number | null | undefined, d = 0) => (v == null ? "–" : formatNumber(v, locale, d));
  const kg = (v: number | null | undefined, d = 1) => (v == null ? "–" : t("reports.client.kg", { value: n(v, d) }));
  return (
    <article className="mx-auto max-w-3xl space-y-6 print:max-w-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <PrintLogo className="mb-3" />
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-fg-2">{name} · {t("reports.periodLabel", { from: formatDate(period.from, locale), to: formatDate(period.to, locale) })}</p>
          <p className="text-xs text-fg-3">{t("reports.generated", { date: formatDate(period.today, locale) })} · {t("reports.client.noMedical")}</p>
        </div>
        <PrintButton label={t("reports.print")} />
      </header>
      {children}
      {picker && <PeriodPicker basePath={basePath} presets={["7", "30", "gesamt"]} labelPrefix="reports.client.presets" current={period.preset} from={period.from} to={period.to} t={t} />}
      {!report ? <Alert tone="danger">{t("reports.error")}</Alert> : (
        <>
          {show("training") && (
          <section className="break-inside-avoid space-y-3" aria-labelledby="cr-training">
            <h2 id="cr-training" className="text-lg font-semibold">{t("reports.client.training")}</h2>
            {report.training.sessions === 0 ? <p className="text-sm text-fg-3">{t("reports.client.noTraining")}</p> : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard label={t("reports.client.sessions")} value={n(report.training.sessions)} hint={`${n(report.training.perWeek, 1)} ${t("reports.client.perWeek")}`} />
                  <StatCard label={t("reports.client.duration")} value={t("reports.client.minutes", { value: n(report.training.minutes) })} />
                  <StatCard label={t("reports.client.volume")} value={kg(report.training.volumeKg, 0)} hint={`${n(report.training.sets)} ${t("reports.client.sets")} · ${n(report.training.reps)} ${t("reports.client.reps")}`} />
                </div>
                {report.training.avgRpe != null && <p className="text-sm text-fg-2">{t("reports.client.avgRpe")}: {n(report.training.avgRpe, 1)}</p>}
                <Card>
                  <CardHeader title={t("reports.client.byMuscle")} />
                  <CardBody tabIndex={0} className="overflow-x-auto">
                    <table className="w-full text-sm" data-testid="report-muscles">
                      <thead className="text-left text-xs text-fg-3"><tr>
                        <th className="py-1 pr-3 font-medium">{t("reports.client.muscle")}</th>
                        <th className="py-1 pr-3 text-right font-medium">{t("reports.client.sets")}</th>
                        <th className="py-1 text-right font-medium">{t("reports.client.volume")}</th>
                      </tr></thead>
                      <tbody className="divide-y divide-line">
                        {report.training.byMuscle.map((m) => (
                          <tr key={m.muscle}>
                            <td className="py-1 pr-3">{m.muscle === "other" ? t("activities.types.other") : t(`training.muscles.${m.muscle}` as MessageKey)}</td>
                            <td className="py-1 pr-3 text-right tabular-nums">{n(m.sets)}</td>
                            <td className="py-1 text-right tabular-nums">{kg(m.volumeKg, 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardBody>
                </Card>
                {report.training.topExercises.length > 0 && (
                  <Card>
                    <CardHeader title={t("reports.client.topExercises")} />
                    <CardBody tabIndex={0} className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="text-left text-xs text-fg-3"><tr>
                          <th className="py-1 pr-3 font-medium">{t("reports.client.exercise")}</th>
                          <th className="py-1 pr-3 text-right font-medium">{t("reports.client.sets")}</th>
                          <th className="py-1 pr-3 text-right font-medium">{t("reports.client.volume")}</th>
                          <th className="py-1 text-right font-medium">{t("reports.client.maxWeight")}</th>
                        </tr></thead>
                        <tbody className="divide-y divide-line">
                          {report.training.topExercises.map((e) => (
                            <tr key={e.name}>
                              <td className="py-1 pr-3">{e.name}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{n(e.sets)}</td>
                              <td className="py-1 pr-3 text-right tabular-nums">{kg(e.volumeKg, 0)}</td>
                              <td className="py-1 text-right tabular-nums">{kg(e.maxKg)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </CardBody>
                  </Card>
                )}
                {report.training.records.length > 0 && (
                  <div>
                    <h3 className="mb-1 font-medium">{t("reports.client.records")}</h3>
                    <ul className="space-y-1 text-sm">
                      {report.training.records.map((rec, i) => (
                        <li key={i}>{(contentLocale(locale) === "en" ? rec.nameEn : null) ?? rec.name}: {kg(Number(rec.value))} ({t(`reports.client.recordKinds.${rec.kind}`)}, {formatDate(rec.achievedAt, locale)})</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
          )}

          {show("progress") && (
          <section className="break-inside-avoid space-y-2" aria-labelledby="cr-weight">
            <h2 id="cr-weight" className="text-lg font-semibold">{t("reports.client.weight")}</h2>
            {report.weight.count === 0 || report.weight.first == null || report.weight.last == null
              ? <p className="text-sm text-fg-3">{t("reports.client.noWeight")}</p>
              : <p className="text-sm">{t("reports.client.weightChange", {
                  first: kg(report.weight.first), last: kg(report.weight.last),
                  change: `${report.weight.last - report.weight.first >= 0 ? "+" : "−"}${kg(Math.abs(report.weight.last - report.weight.first))}`,
                })}</p>}
            <Link href={progressPath} className="text-sm text-gold hover:underline print:hidden">{t("reports.client.progressLink")}</Link>
          </section>
          )}

          {show("checkins") && (
          <section className="break-inside-avoid space-y-2" aria-labelledby="cr-checkins">
            <h2 id="cr-checkins" className="text-lg font-semibold">{t("reports.client.checkins")}</h2>
            <p className="text-sm text-fg-2">{t("reports.client.checkinSummary", { submitted: report.checkins.submitted, due: report.checkins.due })}</p>
            {report.checkins.list.length > 0 && (
              <ul className="space-y-1 text-sm">
                {report.checkins.list.map((c, i) => <li key={i}>{formatDate(c.dueDate, locale)} · {c.title} · {t(`checkins.status.${c.status}` as MessageKey)}</li>)}
              </ul>
            )}
          </section>
          )}

          {show("habits") && (
          <section className="break-inside-avoid space-y-2" aria-labelledby="cr-habits">
            <h2 id="cr-habits" className="text-lg font-semibold">{t("reports.client.habits")}</h2>
            {report.habits.length === 0 ? <p className="text-sm text-fg-3">{t("reports.client.noHabits")}</p> : (
              <ul className="space-y-1 text-sm">
                {report.habits.map((h, i) => <li key={i}>{h.title}: {t("reports.client.habitRow", { logged: h.logged, expected: h.expected })}</li>)}
              </ul>
            )}
          </section>
          )}

          {show("nutrition") && (
          <section className="break-inside-avoid space-y-2" aria-labelledby="cr-nutrition">
            <h2 id="cr-nutrition" className="text-lg font-semibold">{t("reports.client.nutrition")}</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <StatCard label={t("reports.client.daysLogged")} value={n(report.nutrition.daysLogged)} />
              <StatCard label={t("reports.client.avgKcal")} value={n(report.nutrition.avgKcal)} />
              <StatCard label={t("reports.client.avgProtein")} value={n(report.nutrition.avgProteinG, 1)} />
              <StatCard label={t("reports.client.waterDays")} value={n(report.nutrition.waterDays)} />
            </div>
            <p className="text-xs text-fg-3">{t("reports.client.nutritionNote")}</p>
          </section>
          )}

          {show("activities") && (
          <section className="break-inside-avoid space-y-2" aria-labelledby="cr-activities">
            <h2 id="cr-activities" className="text-lg font-semibold">{t("reports.client.activities")}</h2>
            {report.activities.count === 0 ? <p className="text-sm text-fg-3">{t("reports.client.noActivities")}</p> : (
              <>
                <p className="text-sm">{n(report.activities.count)} {t("reports.client.activityCount")} · {t("reports.client.minutes", { value: n(report.activities.minutes) })} · {t("reports.client.km", { value: n(report.activities.distanceKm, 1) })}</p>
                <ul className="space-y-1 text-sm">
                  {report.activities.byType.map((a) => <li key={a.type}>{t(`activities.types.${a.type}` as MessageKey)}: {n(a.count)} · {t("reports.client.minutes", { value: n(a.minutes) })}</li>)}
                </ul>
              </>
            )}
          </section>
          )}
        </>
      )}
    </article>
  );
}
