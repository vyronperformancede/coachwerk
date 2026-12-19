import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { AdminDeleteAccountButton, PrivacyStatusForm } from "@/components/admin/admin-forms";
import { createClient } from "@/lib/supabase/server";
import { DeadlineBadge } from "@/components/admin-ops/deadline-badge";

export default async function AdminPrivacyPage() {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const supabase = await createClient();
  // Nur Art, Status und Zeitpunkte – keine Freitextnotizen von Kunden einer Organisation
  const { data } = await supabase.from("privacy_requests").select("id, organization_id, user_id, kind, status, created_at, completed_at, account_deleted_at")
    .order("created_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("admin.privacy.title")} />
      <Alert tone="info">{t("admin.privacy.hint")} {t("adminOps.deadline.hint")}</Alert>
      {rows.length === 0 ? <EmptyState title={t("admin.privacy.empty")} /> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Card>
                <CardBody className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-fg">{t(`admin.privacy.kinds.${r.kind}` as MessageKey)}</p>
                    <p className="text-xs text-fg-3">{t("admin.privacy.created")} {formatDateTime(r.created_at, locale)}</p>
                  </div>
                  {r.organization_id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <DeadlineBadge createdAt={r.created_at} status={r.status} />
                      <Badge>{t("admin.privacy.org")}</Badge>
                      <Badge tone={r.status === "completed" ? "success" : "warning"}>{t(`admin.privacy.statuses.${r.status}` as MessageKey)}</Badge>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2"><DeadlineBadge createdAt={r.created_at} status={r.status} /><Badge tone="gold">{t("admin.privacy.platform")}</Badge><PrivacyStatusForm id={r.id} status={r.status} />{r.kind === "erasure" && r.user_id && ["open", "in_progress"].includes(r.status) && <AdminDeleteAccountButton id={r.id} />}{r.account_deleted_at && <Badge tone="danger">{t("admin.privacy.accountDeleted")}</Badge>}</div>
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
