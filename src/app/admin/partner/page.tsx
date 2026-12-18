import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import { requireSuperAdmin } from "@/server/auth";
import { loadActivePromoCodes, loadPartnerAdmin, type PartnerAdminRow } from "@/server/admin-growth";
import { assignPartnerAction } from "@/server/admin-growth-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Select } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { PayoutButton } from "@/components/admin-growth/buttons";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminPartners");

export default async function AdminPartnerPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  let rows: PartnerAdminRow[] | null = null;
  try { rows = await loadPartnerAdmin(); } catch { rows = null; }
  const codes = await loadActivePromoCodes();
  const money = (c: number) => formatMoney(c, locale);
  const thisMonth = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("adminGrowth.partnerAdmin.title")} description={t("adminGrowth.partnerAdmin.lead")} />
      <Card>
        <CardBody>
          <h2 className="mb-3 font-semibold">{t("adminGrowth.partnerAdmin.assignTitle")}</h2>
          <ActionForm action={assignPartnerAction} submitLabel={t("adminGrowth.partnerAdmin.assign")} className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.partnerAdmin.code")}</span>
              <Select name="code" required>
                {codes.map((c) => <option key={c.id} value={c.id}>{c.code}{c.partner_user_id ? ` · ${c.commission_pct} %` : ""}</option>)}
              </Select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.partnerAdmin.email")}</span>
              <Input name="email" type="email" maxLength={200} />
              <span className="block text-xs font-normal text-fg-3">{t("adminGrowth.partnerAdmin.removeHint")}</span>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.partnerAdmin.pct")}</span>
              <Input name="pct" inputMode="decimal" defaultValue="10" />
            </label>
          </ActionForm>
        </CardBody>
      </Card>
      {!rows ? <Alert tone="danger">{t("errors.generic")}</Alert> : rows.length === 0 ? <EmptyState title={t("adminGrowth.partnerAdmin.empty")} /> : (
        <ul className="space-y-3" data-testid="partner-admin">
          {rows.map((p) => (
            <li key={p.userId}>
              <Card>
                <CardBody className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-fg">{p.name || p.email}</p>
                    <span className="font-mono text-sm text-gold">{p.codes}</span>
                  </div>
                  <p className="text-sm text-fg-2">
                    {t("adminGrowth.partnerAdmin.earned", { amount: money(p.earnedCents) })} · {t("adminGrowth.partnerAdmin.paidTotal", { amount: money(p.paidCents) })} · {t("adminGrowth.partnerAdmin.openAmount", { amount: money(p.openCents) })}
                  </p>
                  {(p.months ?? []).length > 0 && (
                    <ul className="divide-y divide-line text-sm">
                      {(p.months ?? []).map((m) => (
                        <li key={m.month} className="flex flex-wrap items-center justify-between gap-2 py-2">
                          <span>{m.month} · {money(m.commissionCents)}</span>
                          {m.paid ? <Badge tone="success">{t("adminGrowth.partnerAdmin.paidBadge")}</Badge>
                            : m.month >= thisMonth ? <Badge>{t("adminGrowth.partnerAdmin.runningBadge")}</Badge>
                            : <PayoutButton partner={p.userId} month={m.month} />}
                        </li>
                      ))}
                    </ul>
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
