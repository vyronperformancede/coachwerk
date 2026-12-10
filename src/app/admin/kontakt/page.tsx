import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { ContactStatusForm } from "@/components/admin/admin-forms";
import { createClient } from "@/lib/supabase/server";

export default async function AdminContactPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("contact_requests").select("id, name, email, topic, message, status, created_at")
    .order("created_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("admin.contact.title")} description={t("admin.contact.hint")} />
      {rows.length === 0 ? <EmptyState title={t("admin.contact.empty")} /> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card>
                <CardBody className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-fg">{r.name} <a href={`mailto:${r.email}`} className="font-normal text-gold hover:underline">{r.email}</a></p>
                      <p className="text-xs text-fg-3">{formatDateTime(r.created_at, locale)}</p>
                    </div>
                    <Badge tone={r.status === "new" ? "warning" : "neutral"}>{t(`site.contact.topics.${r.topic}` as MessageKey)}</Badge>
                  </div>
                  <p className="whitespace-pre-line text-sm text-fg-2">{r.message}</p>
                  <ContactStatusForm id={r.id} status={r.status} />
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
