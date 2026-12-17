import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadActionList } from "@/server/admin-insights";
import { sendReminderAction } from "@/server/admin-insights-actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminActions");

/** Zeitpunkt der Anfrage (Server-Komponente, einmal je Aufruf). */
const requestTime = () => new Date().getTime();

export default async function AdminActionsPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  let list: Awaited<ReturnType<typeof loadActionList>> | null = null;
  try { list = await loadActionList(); } catch { list = null; }
  const now = requestTime();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminInsights.actions.title")} description={t("adminInsights.actions.subtitle")} />
      {!list ? <Alert tone="danger">{t("adminInsights.common.error")}</Alert> : (
        <>
          <Card>
            <CardHeader title={`${t("adminInsights.actions.trialsTitle")} (${formatNumber(list.trials.length, locale)})`} />
            <CardBody>
              {list.trials.length === 0 ? <p className="text-sm text-fg-2">{t("adminInsights.actions.trialsEmpty")}</p> : (
                <ul className="divide-y divide-line" data-testid="admin-trials">
                  {list.trials.map((r) => {
                    const ended = new Date(r.trialEnd).getTime() < now;
                    return (
                      <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                        <div className="min-w-0 space-y-0.5 text-sm">
                          <p className="font-medium">{r.name} <Badge className="ml-1">{t(`adminInsights.common.kinds.${r.kind}`)}</Badge></p>
                          <p className="text-fg-2">{[r.ownerName, r.ownerEmail].filter(Boolean).join(" · ")}</p>
                          <p className={ended ? "text-danger" : "text-warning"}>
                            {t(ended ? "adminInsights.actions.ended" : "adminInsights.actions.ends", { date: formatDate(r.trialEnd, locale) })}
                            {" · "}
                            <span className="text-fg-2">{r.activity > 0 ? t("adminInsights.actions.activity", { count: formatNumber(r.activity, locale) }) : t("adminInsights.actions.noActivity")}</span>
                          </p>
                          {r.autoReminderAt && <p className="text-xs text-fg-3">{t("adminInsights.actions.autoReminder", { date: formatDate(r.autoReminderAt, locale) })}</p>}
                          {r.manualReminderAt && <p className="text-xs text-fg-3">{t("adminInsights.actions.manualReminder", { date: formatDate(r.manualReminderAt, locale) })}</p>}
                        </div>
                        <ActionForm action={sendReminderAction} submitLabel={t("adminInsights.actions.remind")} variant="secondary" hidden={{ org: r.id, kind: "trial_ending" }} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`${t("adminInsights.actions.paymentsTitle")} (${formatNumber(list.payments.length, locale)})`} />
            <CardBody>
              {list.payments.length === 0 ? <p className="text-sm text-fg-2">{t("adminInsights.actions.paymentsEmpty")}</p> : (
                <ul className="divide-y divide-line" data-testid="admin-payments">
                  {list.payments.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div className="min-w-0 space-y-0.5 text-sm">
                        <p className="font-medium">{r.name} <Badge className="ml-1">{t(`adminInsights.common.kinds.${r.kind}`)}</Badge>{r.plan && <span className="ml-1 text-fg-3">{r.plan}</span>}</p>
                        <p className="text-fg-2">{[r.ownerName, r.ownerEmail].filter(Boolean).join(" · ")}</p>
                        <p className="text-danger">
                          {t(`adminInsights.actions.status.${r.status}` as MessageKey)}
                          {r.openCents ? ` · ${t("adminInsights.actions.open", { amount: formatMoney(r.openCents, locale) })}` : ""}
                          {r.since ? ` · ${t("adminInsights.actions.since", { date: formatDate(r.since, locale) })}` : ""}
                        </p>
                        {r.manualReminderAt && <p className="text-xs text-fg-3">{t("adminInsights.actions.manualReminder", { date: formatDate(r.manualReminderAt, locale) })}</p>}
                      </div>
                      <ActionForm action={sendReminderAction} submitLabel={t("adminInsights.actions.remind")} variant="secondary" hidden={{ org: r.id, kind: "payment_failed" }} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <p className="text-xs text-fg-3">{t("adminInsights.common.demoExcluded")}</p>
        </>
      )}
    </div>
  );
}
