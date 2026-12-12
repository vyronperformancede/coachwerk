import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { DeleteFieldButton, NewFieldForm } from "@/components/clients/crm-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("customFields");

export default async function CustomFieldsPage() {
  const { membership } = await requirePermission("organization.manage");
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("custom_field_definitions").select("id, label, field_type, options").eq("organization_id", membership.organizationId).eq("entity", "client").order("sort_order");
  const fields = data ?? [];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/kunden" className="text-sm text-fg-2 hover:text-gold">← {t("clients.title")}</Link>
      <PageHeader title={t("clients.fields.title")} description={t("clients.fields.subtitle")} />
      <Card>
        <CardBody>
          {fields.length === 0 ? <EmptyState title={t("clients.fields.empty")} /> : (
            <ul className="divide-y divide-line">
              {fields.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span><span className="font-medium">{f.label}</span> <span className="text-fg-3">· {t(`clients.fields.types.${f.field_type as "text"}`)}{f.options.length ? ` (${f.options.join(", ")})` : ""}</span></span>
                  <DeleteFieldButton id={f.id} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card><CardHeader title={t("clients.fields.new")} /><CardBody><NewFieldForm /></CardBody></Card>
    </div>
  );
}
