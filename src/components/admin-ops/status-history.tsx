import { getT } from "@/i18n/server";
import { formatDate, formatDateTime, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { statusBars, type PublicIncident } from "@/lib/admin-ops/system-watch";

const BAR = { ok: "bg-success/70", degraded: "bg-warning", down: "bg-danger" } as const;

/** Öffentlicher Verlauf auf /status: Tagesbalken je Komponente (90 Tage) und Liste der Störungen. */
export async function StatusHistory({ incidents, now }: { incidents: PublicIncident[]; now: Date }) {
  const { t, locale } = await getT();
  const components: [string, MessageKey][] = [["database", "site.status.components.database"], ["auth", "site.status.components.auth"]];
  return (
    <section className="space-y-4" aria-labelledby="status-history" data-testid="status-history">
      <h2 id="status-history" className="text-lg font-semibold">{t("adminOps.history.title")}</h2>
      <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
        {components.map(([key, label]) => {
          const bars = statusBars(incidents, key, 90, now);
          return (
            <div key={key}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span>{t(label)}</span>
                <span className="text-fg-2">{t("adminOps.history.uptime", { pct: formatNumber(bars.uptimePct, locale, 2) })}</span>
              </div>
              <ul className="flex h-8 gap-px" aria-label={t(label)}>
                {bars.days.map((d) => {
                  const date = formatDate(d.date, locale);
                  const title = t(d.state === "ok" ? "adminOps.history.dayOk" : d.state === "down" ? "adminOps.history.dayDown" : "adminOps.history.dayDegraded", { date });
                  return <li key={d.date} title={title} aria-label={title} className={`min-w-0 flex-1 rounded-[2px] ${BAR[d.state]}`} />;
                })}
              </ul>
              <div className="mt-1 flex justify-between text-xs text-fg-3"><span>{t("adminOps.history.past")}</span><span>{t("adminOps.history.today")}</span></div>
            </div>
          );
        })}
        <p className="flex flex-wrap gap-4 text-xs text-fg-2">
          <span className="flex items-center gap-1"><span className={`inline-block size-3 rounded-sm ${BAR.ok}`} />{t("adminOps.history.legendOk")}</span>
          <span className="flex items-center gap-1"><span className={`inline-block size-3 rounded-sm ${BAR.degraded}`} />{t("adminOps.history.legendDegraded")}</span>
          <span className="flex items-center gap-1"><span className={`inline-block size-3 rounded-sm ${BAR.down}`} />{t("adminOps.history.legendDown")}</span>
        </p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">{t("adminOps.history.incidents")}</h3>
        {incidents.length === 0 ? <p className="text-sm text-fg-2">{t("adminOps.history.noIncidents")}</p> : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {incidents.map((i) => (
              <li key={`${i.component}-${i.startedAt}`} className="flex flex-wrap justify-between gap-2 p-3">
                <span>{t(`adminOps.watch.checks.${i.component}` as MessageKey)}: {t(`adminOps.watch.severity.${i.severity}` as MessageKey)}</span>
                <span className="text-fg-2">
                  {i.resolvedAt
                    ? t("adminOps.watch.range", { from: formatDateTime(i.startedAt, locale), to: formatDateTime(i.resolvedAt, locale) })
                    : `${formatDateTime(i.startedAt, locale)}, ${t("adminOps.history.ongoing")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
