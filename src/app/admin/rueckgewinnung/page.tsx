import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { loadActivePromoCodes, loadWinbackList, type WinbackRow } from "@/server/admin-growth";
import { sendWinbackAction } from "@/server/admin-growth-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Select } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminWinback");

const recent = (d: string | null) => !!d && Date.now() - new Date(d).getTime() < 90 * 86400000;

export default async function AdminWinbackPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  let rows: WinbackRow[] | null = null;
  try { rows = await loadWinbackList(); } catch { rows = null; }
  const promos = (await loadActivePromoCodes()).filter((p) => p.active);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("adminGrowth.winback.title")} description={t("adminGrowth.winback.lead")} />
      <Alert>{t("adminGrowth.winback.hint")}</Alert>
      {!rows ? <Alert tone="danger">{t("errors.generic")}</Alert> : rows.length === 0 ? <EmptyState title={t("adminGrowth.winback.empty")} /> : (
        <ul className="space-y-2" data-testid="winback-list">
          {rows.map((r) => (
            <li key={r.id}>
              <Card>
                <CardBody className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-fg">{r.name}</p>
                    {r.plan && <Badge>{r.plan}</Badge>}
                    <Badge tone={r.wasPaying ? "gold" : "neutral"}>{r.wasPaying ? t("adminGrowth.winback.wasPaying") : t("adminGrowth.winback.trialOnly")}</Badge>
                    <Badge tone="warning">{t(`adminGrowth.winback.reasons.${r.reason ?? "none"}` as MessageKey)}</Badge>
                  </div>
                  <p className="text-xs text-fg-3">
                    {[r.ownerName, r.ownerEmail].filter(Boolean).join(" · ")} · {t("adminGrowth.winback.canceled", { date: formatDate(r.canceledAt, locale) })}
                    {r.lastWinbackAt && ` · ${t("adminGrowth.winback.lastSent", { date: formatDate(r.lastWinbackAt, locale) })}`}
                  </p>
                  {recent(r.lastWinbackAt) ? <p className="text-sm text-fg-3">{t("adminGrowth.winback.recent")}</p> : (
                    <ActionForm action={sendWinbackAction} submitLabel={t("adminGrowth.winback.send")} variant="secondary" hidden={{ org: r.id }} className="flex flex-wrap items-end gap-3">
                      <label className="block space-y-1.5 text-sm font-medium">
                        <span>{t("adminGrowth.winback.promo")}</span>
                        <Select name="promo" defaultValue="">
                          <option value="">{t("adminGrowth.winback.noPromo")}</option>
                          {promos.map((p) => <option key={p.id} value={p.id}>{p.code}{p.percent_off ? ` (${p.percent_off} %)` : ""}</option>)}
                        </Select>
                      </label>
                    </ActionForm>
                  )}
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
