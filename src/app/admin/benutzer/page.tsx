import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { AdminPager, AdminSearch } from "@/components/admin/admin-search";
import { UserLockForm } from "@/components/admin/admin-forms";
import { adminListQuery } from "@/lib/admin-query";
import { loadAdminUsers } from "@/server/admin";
import { requireSuperAdmin } from "@/server/auth";

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/benutzer">) {
  const me = await requireSuperAdmin();
  const { t, locale } = await getT();
  const { q, page } = adminListQuery.parse(await searchParams);
  const { rows, hasMore } = await loadAdminUsers(q, page);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("admin.users.title")} />
      <AdminSearch action="/admin/benutzer" query={q} label={t("admin.users.search")} submitLabel={t("common.search")} />
      {rows.length === 0 ? <EmptyState title={t("admin.users.empty")} /> : (
        <ul className="space-y-3">
          {rows.map((u) => (
            <li key={u.id}>
              <Card>
                <CardBody className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold text-fg">{u.name || u.email}</h2>
                      <p className="truncate text-sm text-fg-2">{u.email}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {u.isAdmin && <Badge tone="gold">{t("admin.users.admin")}</Badge>}
                      {!u.emailConfirmed && <Badge tone="warning">{t("admin.users.unconfirmed")}</Badge>}
                      {u.lockedAt && <Badge tone="danger">{t("admin.users.lockedSince", { date: formatDate(u.lockedAt, locale) })}</Badge>}
                    </div>
                  </div>
                  <p className="text-xs text-fg-3">
                    {t("admin.users.created")} {formatDate(u.createdAt, locale)} · {t("admin.users.lastSignIn")} {u.lastSignInAt ? formatDateTime(u.lastSignInAt, locale) : t("admin.users.never")}
                  </p>
                  {u.memberships.length > 0 && (
                    <p className="text-xs text-fg-2">
                      {t("admin.users.memberships")}: {u.memberships.map((m) => `${m.org} (${t(`team.roles.${m.role}` as MessageKey)})`).join(", ")}
                    </p>
                  )}
                  {u.id !== me.id && <div className="flex flex-wrap gap-2"><UserLockForm userId={u.id} locked={!!u.lockedAt} /></div>}
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AdminPager base="/admin/benutzer" query={q} page={page} hasMore={hasMore} prevLabel={t("common.previous")} nextLabel={t("common.next")} label={t("admin.pagination")} />
    </div>
  );
}
