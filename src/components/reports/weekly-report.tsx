import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { ReportSnapshot } from "@/server/client-reports";
import { Alert } from "@/components/ui/feedback";
import { ClientReport } from "./client-report";

/** Wochen-/Periodenbericht aus einem gespeicherten Datenstand (Coach-Vorschau und Kundenansicht). */
export async function WeeklyReportView({ row, name, progressPath, today }: {
  row: { title: string; intro: string | null; coach_comment: string | null; sections: string[]; period_from: string; period_to: string; data: unknown };
  name: string; progressPath: string; today: string;
}) {
  const { t, locale } = await getT();
  const snap = row.data as ReportSnapshot | null;
  return (
    <div className="min-w-0 space-y-6">
      <ClientReport report={snap?.report ?? null} name={name} basePath="" title={row.title} progressPath={progressPath} picker={false}
        period={{ preset: "individuell", from: row.period_from, to: row.period_to, today }} sections={row.sections}>
        {row.intro && <p className="whitespace-pre-wrap text-sm text-fg-2">{row.intro}</p>}
        {row.coach_comment && (
          <Alert tone="info" title={t("weeklyReports.commentTitle")}><p className="whitespace-pre-wrap">{row.coach_comment}</p></Alert>
        )}
      </ClientReport>
      {row.sections.includes("tasks") && snap && (
        <section className="mx-auto max-w-3xl break-inside-avoid space-y-2 print:max-w-none" aria-labelledby="wr-tasks">
          <h2 id="wr-tasks" className="text-lg font-semibold">{t("weeklyReports.section.tasks")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <h3 className="mb-1 font-medium">{t("weeklyReports.tasksDone", { count: snap.tasks.done.length })}</h3>
              <ul className="space-y-1">{snap.tasks.done.map((d, i) => <li key={i}>✓ {d.title}</li>)}</ul>
            </div>
            <div>
              <h3 className="mb-1 font-medium">{t("weeklyReports.tasksOpen", { count: snap.tasks.open.length })}</h3>
              <ul className="space-y-1">{snap.tasks.open.map((o, i) => <li key={i}>○ {o.title}{o.dueAt ? ` · ${formatDate(o.dueAt, locale)}` : ""}</li>)}</ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
