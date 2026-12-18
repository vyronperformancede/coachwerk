import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { OrgPrivacyStatusForm } from "./status-form";
import { DeadlineBadge } from "@/components/admin-ops/deadline-badge";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("privacyRequests");

export default async function OrgPrivacyPage() {
  const { membership } = await requirePermission("privacy.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("privacy_requests").select("id, user_id, kind, status, created_at, completed_at")
    .eq("organization_id", membership.organizationId).order("created_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const { data: clients } = userIds.length
    ? await supabase.from("clients").select("id, user_id, first_name, last_name").eq("organization_id", membership.organizationId).in("user_id", userIds)
    : { data: [] };
  const clientOf = new Map((clients ?? []).map((c) => [c.user_id, c]));
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("privacyOrg.title")} description={t("privacyOrg.subtitle")} />
      <Alert tone="info">{t("privacyOrg.howTo")} {t("adminOps.deadline.hint")}</Alert>
      {rows.length === 0 ? <EmptyState title={t("privacyOrg.empty")} /> : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const c = clientOf.get(r.user_id);
            return (
              <li key={r.id}>
                <Card>
                  <CardBody className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-fg">{t(`admin.privacy.kinds.${r.kind}` as MessageKey)}</p>
                      <p className="text-xs text-fg-3">
                        {c ? <Link href={`/app/kunden/${c.id}`} className="text-gold hover:underline">{`${c.first_name} ${c.last_name ?? ""}`.trim()}</Link> : t("privacyOrg.deletedClient")}
                        {" · "}{formatDateTime(r.created_at, locale)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DeadlineBadge createdAt={r.created_at} status={r.status} />
                      <Badge tone={r.status === "completed" ? "success" : r.status === "rejected" ? "neutral" : "warning"}>{t(`admin.privacy.statuses.${r.status}` as MessageKey)}</Badge>
                      <OrgPrivacyStatusForm id={r.id} status={r.status} />
                    </div>
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
