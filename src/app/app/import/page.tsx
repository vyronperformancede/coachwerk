import Link from "next/link";
import { FileUp } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { IMPORT_ENTITIES } from "@/lib/import";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { createImportJobAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("dataImport");

const STATUS_TONE = { draft: "neutral", imported: "success", undone: "warning" } as const;

export default async function ImportPage() {
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const allowed = IMPORT_ENTITIES.filter((e) => permissions.has(e === "exercises" ? "exercises.manage" : "clients.manage"));
  const supabase = await createClient();
  const { data: jobs } = await supabase.from("import_jobs").select("id, entity, file_name, row_count, status, created_at, stats")
    .eq("organization_id", membership.organizationId).order("created_at", { ascending: false }).limit(50);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("import.title")} description={t("import.subtitle")} />
      {allowed.length > 0 && (
        <Card>
          <CardHeader title={t("import.newTitle")} description={t("import.newHint")} />
          <CardBody>
            <ActionForm action={createImportJobAction} submitLabel={t("import.upload")}>
              <Field label={t("import.entity")}>{(p) => (
                <Select {...p} name="entity" defaultValue={allowed[0]}>
                  {allowed.map((e) => <option key={e} value={e}>{t(`import.entities.${e}` as MessageKey)}</option>)}
                </Select>
              )}</Field>
              <Field label={t("import.file")} hint={t("import.fileHint")}>{(p) => <Input {...p} type="file" name="file" required accept=".csv,.xlsx,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />}</Field>
            </ActionForm>
            <div className="mt-4 space-y-1 text-xs text-fg-3">
              <p>{t("import.formatsNote")}</p>
              <p>{t("import.platformNote")}</p>
            </div>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title={t("import.history")} />
        {!jobs?.length ? <CardBody><EmptyState icon={<FileUp className="size-6" aria-hidden />} title={t("import.empty")} /></CardBody> : (
          <ul className="divide-y divide-line">
            {jobs.map((j) => (
              <li key={j.id}><Link href={`/app/import/${j.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2">
                <span className="min-w-0"><span className="block break-all font-medium">{j.file_name}</span>
                  <span className="text-sm text-fg-3">{t(`import.entities.${j.entity}` as MessageKey)} · {t("import.rows", { count: j.row_count })} · {formatDateTime(j.created_at, locale)}</span></span>
                <Badge tone={STATUS_TONE[j.status as keyof typeof STATUS_TONE] ?? "neutral"}>{t(`import.status.${j.status}` as MessageKey)}</Badge>
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
