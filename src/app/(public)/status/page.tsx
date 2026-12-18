import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { getT, getLocale } from "@/i18n/server";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { checkHealth, type CheckState } from "@/server/health";
import { intlTag } from "@/i18n/config";
import { loadPublicHistory } from "@/server/admin-ops";
import { StatusHistory } from "@/components/admin-ops/status-history";

export const dynamic = "force-dynamic";
export const generateMetadata = () => siteMetadata("status", "/status");

const ICON = { ok: CheckCircle2, degraded: AlertTriangle, down: XCircle } as const;
const COLOR = { ok: "text-success", degraded: "text-warning", down: "text-danger" } as const;

export default async function StatusPage() {
  const { t } = await getT();
  const locale = await getLocale();
  const [report, history] = await Promise.all([checkHealth(), loadPublicHistory()]);
  const Overall = ICON[report.status];
  const rows: [string, CheckState][] = [
    [t("site.status.components.app"), report.checks.app],
    [t("site.status.components.database"), report.checks.database],
    [t("site.status.components.auth"), report.checks.auth],
  ];
  return (
    <>
      <PageIntro title={t("site.status.title")} intro={t("site.status.intro")} />
      <section className="mx-auto max-w-3xl space-y-6 px-4 pb-16">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-5" role="status">
          <Overall aria-hidden className={`size-6 ${COLOR[report.status]}`} />
          <p className="text-lg font-semibold">{t(`site.status.overall.${report.status}`)}</p>
        </div>
        {report.maintenance && <p className="rounded-xl border border-line bg-surface p-4 text-sm">{t("site.status.maintenance")}</p>}
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {rows.map(([label, state]) => {
            const Icon = ICON[state];
            return (
              <li key={label} className="flex items-center justify-between gap-4 p-4">
                <span>{label}</span>
                <span className="flex items-center gap-2 text-sm">
                  <Icon aria-hidden className={`size-4 ${COLOR[state]}`} />
                  {t(`site.status.state.${state}`)}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-fg-2">
          {t("site.status.checkedAt", { time: new Date(report.checkedAt).toLocaleString(intlTag(locale), { timeZone: "Europe/Berlin" }) })}
        </p>
        <StatusHistory incidents={history} now={new Date(report.checkedAt)} />
        <p className="text-sm text-fg-2">{t("site.status.note")}</p>
      </section>
    </>
  );
}
