import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Badge } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { IncidentRow } from "@/server/admin-ops";

/** Systemwächter im Super-Admin-Bereich: offene Störungen und Verlauf der letzten 30 Tage. */
export async function SystemWatchCard({ incidents }: { incidents: IncidentRow[] }) {
  const { t, locale } = await getT();
  const open = incidents.filter((i) => !i.resolved_at);
  const past = incidents.filter((i) => i.resolved_at);
  const row = (i: IncidentRow) => {
    const Icon = i.severity === "down" ? XCircle : AlertTriangle;
    return (
      <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span className="flex items-center gap-2">
          <Icon aria-hidden className={`size-4 ${i.severity === "down" ? "text-danger" : "text-warning"}`} />
          <span className="font-medium text-fg">{t(`adminOps.watch.checks.${i.check_key}` as MessageKey)}</span>
          <Badge tone={i.severity === "down" ? "danger" : "warning"}>{t(`adminOps.watch.severity.${i.severity}` as MessageKey)}</Badge>
          {i.is_public && <Badge>{t("adminOps.watch.publicBadge")}</Badge>}
        </span>
        <span className="text-xs text-fg-3">
          {i.resolved_at
            ? t("adminOps.watch.range", { from: formatDateTime(i.started_at, locale), to: formatDateTime(i.resolved_at, locale) })
            : t("adminOps.watch.since", { time: formatDateTime(i.started_at, locale) })}
        </span>
      </li>
    );
  };
  return (
    <Card data-testid="system-watch">
      <CardHeader title={t("adminOps.watch.title")} description={t("adminOps.watch.lead")} />
      <CardBody className="space-y-4">
        {open.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-fg"><CheckCircle2 aria-hidden className="size-4 text-success" />{t("adminOps.watch.allGood")}</p>
        ) : (
          <div>
            <h3 className="text-sm font-semibold text-fg">{t("adminOps.watch.open")}</h3>
            <ul className="divide-y divide-line">{open.map(row)}</ul>
          </div>
        )}
        <div>
          <h3 className="text-sm font-semibold text-fg">{t("adminOps.watch.recent")}</h3>
          {past.length === 0 ? <p className="text-sm text-fg-3">{t("adminOps.watch.none")}</p> : <ul className="divide-y divide-line">{past.map(row)}</ul>}
        </div>
        <p className="text-xs text-fg-3">{t("adminOps.watch.limits")}</p>
      </CardBody>
    </Card>
  );
}
