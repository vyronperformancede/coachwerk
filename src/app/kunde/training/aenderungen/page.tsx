import Link from "next/link";
import { ArrowLeft, Minus, Pencil, Plus, StickyNote } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { loadPlanChange } from "@/server/plan-diff";
import { prescription } from "@/lib/coach-tools/plan-diff";
import { pageMetadata } from "@/lib/page-meta";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";

export const generateMetadata = () => pageMetadata("planChanges");

const weekday = (i: number, locale: string) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)));

/** M11: Was sich im neuen Plan geändert hat (alt gegen neu) und warum. */
export default async function PlanChangesPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const { assignment } = await loadTodayPlan(clientId, isoDateInTz(new Date()));
  const name = (assignment?.workout_programs as { name: string } | null)?.name ?? "";
  const info = assignment ? await loadPlanChange(assignment.program_id, name) : null;
  const k = "coachTools.planDiff";
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("nav.workout")}
      </Link>
      <PageHeader title={t(`${k}.title`)} description={info ? `${info.programName} · ${t(`${k}.version`, { from: info.fromVersion, to: info.toVersion, date: info.effectiveFrom ? formatDate(info.effectiveFrom, locale) : "–" })}` : t(`${k}.lead`)} />
      {!assignment ? <EmptyState title={t(`${k}.noPlan`)} /> : !info ? <EmptyState title={t(`${k}.none`)} /> : (
        <>
          <Card data-testid="plan-note">
            <CardBody className="flex gap-3">
              <StickyNote className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
              <div>
                <p className="text-sm font-medium">{t(`${k}.noteTitle`)}</p>
                <p className="whitespace-pre-wrap text-sm text-fg-2">{info.note || t(`${k}.noNote`)}</p>
              </div>
            </CardBody>
          </Card>
          {info.diff.weeksBefore !== info.diff.weeksAfter && <p className="text-sm text-fg-2">{t(`${k}.weeks`, { before: info.diff.weeksBefore, after: info.diff.weeksAfter })}</p>}
          {info.diff.days.length === 0 ? <EmptyState title={t(`${k}.unchanged`)} /> : (
            <div className="space-y-3" data-testid="plan-diff">
              {info.diff.days.map((d) => (
                <Card key={`${d.week}-${d.day_index}`}>
                  <CardHeader title={`${t(`${k}.week`, { n: d.week + 1 })} · ${weekday(d.day_index, locale)}${d.name ? ` · ${d.name}` : ""}`}
                    description={d.status === "added" ? t(`${k}.dayAdded`) : d.status === "removed" ? t(`${k}.dayRemoved`) : d.status === "restChanged" ? t(d.added.length ? `${k}.restToTrain` : `${k}.trainToRest`) : undefined} />
                  <CardBody className="space-y-2 text-sm">
                    {d.changed.map((c, i) => (
                      <div key={`c${i}`} className="flex items-start gap-2">
                        <Pencil className="mt-0.5 size-4 shrink-0 text-gold" aria-label={t(`${k}.changed`)} />
                        <div className="min-w-0">
                          <p className="font-medium">{c.name}</p>
                          <p className="text-fg-2"><span className="text-fg-3 line-through">{prescription(c.from, locale)}</span> → <span className="text-fg">{prescription(c.to, locale)}</span></p>
                          <p className="text-xs text-fg-3">{c.fields.map((f) => t(`${k}.fields.${f}` as MessageKey)).join(", ")}</p>
                        </div>
                      </div>
                    ))}
                    {d.added.map((n, i) => (
                      <p key={`a${i}`} className="flex items-center gap-2 text-success"><Plus className="size-4 shrink-0" aria-hidden /><span className="text-xs uppercase">{t(`${k}.added`)}</span><span className="text-fg">{n}</span></p>
                    ))}
                    {d.removed.map((n, i) => (
                      <p key={`r${i}`} className="flex items-center gap-2 text-danger"><Minus className="size-4 shrink-0" aria-hidden /><span className="text-xs uppercase">{t(`${k}.removed`)}</span><span className="text-fg-3 line-through">{n}</span></p>
                    ))}
                  </CardBody>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
