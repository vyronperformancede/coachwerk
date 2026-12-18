import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadClientReport } from "@/server/reporting";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { maintenancePlan } from "@/lib/coach-tools/maintenance";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PrintButton } from "@/components/reports/print-button";
import { ClosingNote } from "@/components/coach-tools/closing-note";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("closingReport");

/** M18: Abschluss-Bericht mit Erhaltungsplan (zum Drucken oder als PDF). Keine Speicherung, alles aus vorhandenen Daten. */
export default async function ClosingReportPage({ params }: PageProps<"/app/kunden/[id]/abschluss">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await requirePermission("progress.view");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("first_name, last_name, organization_id, coaching_start, coaching_end, created_at").eq("id", id).maybeSingle();
  if (!client) notFound();
  const tz = await loadOrgTz(client.organization_id);
  const today = isoDateInTz(new Date(requestTime()), tz);
  const from = (client.coaching_start ?? client.created_at.slice(0, 10)) > today ? today : (client.coaching_start ?? client.created_at.slice(0, 10));
  const to = client.coaching_end && client.coaching_end < today && client.coaching_end >= from ? client.coaching_end : today;
  const report = await loadClientReport(id, from, to);
  const name = `${client.first_name} ${client.last_name ?? ""}`.trim();
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);
  const plan = report ? maintenancePlan({ weightFirst: report.weight.first, weightLast: report.weight.last, avgKcal: report.nutrition.avgKcal, perWeek: report.training.perWeek, avgProteinG: report.nutrition.avgProteinG }) : null;
  const habits = (report?.habits ?? []).filter((h) => h.expected > 0 && h.logged / h.expected >= 0.6).slice(0, 5);
  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="closing-report">
      <Link href={`/app/kunden/${id}`} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg print:hidden">
        <ArrowLeft className="size-4" aria-hidden />{name}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><Award className="size-6 text-gold" aria-hidden />{t("coachTools.closing.title")}: {name}</h1>
          <p className="mt-1 text-sm text-fg-2">{t("coachTools.closing.period", { from: formatDate(from, locale), to: formatDate(to, locale) })}</p>
          <p className="mt-1 text-sm text-fg-3 print:hidden">{t("coachTools.closing.lead")}</p>
        </div>
        <PrintButton label={t("coachTools.closing.print")} />
      </header>

      <Card>
        <CardHeader title={t("coachTools.closing.results")} />
        <CardBody>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-fg-3">{t("coachTools.closing.weight")}</dt><dd className="font-medium">
              {report?.weight.first != null && report.weight.last != null
                ? t("coachTools.closing.weightChange", { first: nf(report.weight.first, 1), last: nf(report.weight.last, 1), change: `${plan!.change! > 0 ? "+" : ""}${nf(plan!.change!, 1)}` })
                : t("coachTools.closing.none")}</dd></div>
            <div><dt className="text-fg-3">{t("coachTools.closing.sessions")}</dt><dd className="font-medium">{t("coachTools.closing.sessionsValue", { n: report?.training.sessions ?? 0, perWeek: nf(report?.training.perWeek ?? 0, 1) })}</dd></div>
            <div><dt className="text-fg-3">{t("coachTools.closing.checkins")}</dt><dd className="font-medium">{t("coachTools.closing.checkinsValue", { submitted: report?.checkins.submitted ?? 0, due: report?.checkins.due ?? 0 })}</dd></div>
            <div><dt className="text-fg-3">{t("coachTools.closing.nutrition")}</dt><dd className="font-medium">
              {report?.nutrition.daysLogged ? t("coachTools.closing.nutritionValue", { days: report.nutrition.daysLogged, kcal: nf(report.nutrition.avgKcal ?? 0) }) : t("coachTools.closing.none")}</dd></div>
          </dl>
          {!!report?.training.records.length && (
            <div className="mt-4">
              <p className="mb-1 text-sm text-fg-3">{t("coachTools.closing.records")}</p>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {report.training.records.slice(0, 6).map((r) => <li key={`${r.name}${r.kind}`}>{r.name}: <span className="font-medium tabular-nums">{nf(r.value, 1)} kg</span></li>)}
              </ul>
            </div>
          )}
          {habits.length > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-sm text-fg-3">{t("coachTools.closing.habits")}</p>
              <p className="text-sm">{habits.map((h) => h.title).join(", ")}</p>
            </div>
          )}
        </CardBody>
      </Card>

      {plan && (
        <Card data-testid="maintenance-plan">
          <CardHeader title={t("coachTools.closing.plan")} />
          <CardBody>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              {plan.kcal && <li>{t("coachTools.closing.kcal", { n: nf(plan.kcal) })}</li>}
              {plan.proteinG && <li>{t("coachTools.closing.protein", { n: plan.proteinG })}</li>}
              <li>{t("coachTools.closing.training", { n: plan.sessions })}</li>
              {plan.corridor && <li>{t("coachTools.closing.corridor", { from: nf(plan.corridor.from, 1), to: nf(plan.corridor.to, 1) })}</li>}
              <li>{t("coachTools.closing.keep")}</li>
            </ul>
          </CardBody>
        </Card>
      )}

      <Card><CardBody><ClosingNote /></CardBody></Card>
      <p className="text-xs text-fg-3">{t("coachTools.closing.disclaimer")}</p>
    </div>
  );
}
