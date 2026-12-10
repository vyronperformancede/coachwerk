import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { AdminPager, AdminSearch } from "@/components/admin/admin-search";
import { OrgStatusForm, OverridesForm } from "@/components/admin/admin-forms";
import { adminListQuery } from "@/lib/admin-query";
import { formatBytes, loadAdminOrgs } from "@/server/admin";

export default async function AdminOrgsPage({ searchParams }: PageProps<"/admin/organisationen">) {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const { q, page } = adminListQuery.parse(await searchParams);
  const { rows, hasMore } = await loadAdminOrgs(q, page);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("admin.orgs.title")} />
      <Alert tone="info">{t("admin.orgs.noDataAccess")}</Alert>
      <AdminSearch action="/admin/organisationen" query={q} label={t("admin.orgs.search")} submitLabel={t("common.search")} />
      {rows.length === 0 ? <EmptyState title={t("admin.orgs.empty")} /> : (
        <ul className="space-y-3">
          {rows.map((o) => (
            <li key={o.id}>
              <Card>
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-fg">{o.name} <span className="font-normal text-fg-3">/{o.slug}</span></h2>
                      <p className="text-xs text-fg-3">
                        {t("admin.orgs.owner")}: {o.owner?.name || "–"} {o.owner?.email ? `<${o.owner.email}>` : ""} · {t("admin.orgs.created")} {formatDate(o.createdAt, locale)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={o.status === "active" ? "success" : "danger"}>{t(`admin.orgs.statuses.${o.status}` as MessageKey)}</Badge>
                      {o.isDemo && <Badge>{t("admin.orgs.demo")}</Badge>}
                      {o.plan && <Badge tone="gold">{o.plan}{o.subscriptionStatus ? ` · ${t(`billing.statuses.${o.subscriptionStatus}` as MessageKey)}` : ""}</Badge>}
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <div><dt className="text-fg-3">{t("admin.orgs.clients")}</dt><dd className="tabular-nums">{formatNumber(o.activeClients, locale)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.staff")}</dt><dd className="tabular-nums">{formatNumber(o.staff, locale)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.storage")}</dt><dd className="tabular-nums">{formatBytes(o.storageBytes)}</dd></div>
                    <div><dt className="text-fg-3">{t("admin.orgs.plan")}</dt><dd>{o.trialEnd && o.subscriptionStatus === "trialing" ? t("admin.orgs.trialEnd", { date: formatDate(o.trialEnd, locale) }) : (o.plan ?? "–")}</dd></div>
                  </dl>
                  <div className="flex flex-wrap gap-2"><OrgStatusForm orgId={o.id} status={o.status} /></div>
                  <details className="rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-medium text-fg">{t("admin.orgs.overrides")}{o.overrides ? " ●" : ""}</summary>
                    <div className="mt-3"><OverridesForm orgId={o.id} values={o.overrides} /></div>
                  </details>
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AdminPager base="/admin/organisationen" query={q} page={page} hasMore={hasMore} prevLabel={t("common.previous")} nextLabel={t("common.next")} label={t("admin.pagination")} />
    </div>
  );
}
