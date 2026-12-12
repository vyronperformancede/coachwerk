import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { analyzeImport, type ImportJob } from "@/server/imports";
import { IMPORT_FIELDS, type ImportEntity } from "@/lib/import";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader, StatCard } from "@/components/ui/feedback";
import { Button, buttonClasses } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { deleteImportJobAction, executeImportAction, saveMappingAction, undoImportAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("dataImport");

const TONE = { draft: "neutral", imported: "success", undone: "warning" } as const;

export default async function ImportJobPage({ params }: PageProps<"/app/import/[id]">) {
  const { id } = await params;
  await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: row } = await supabase.from("import_jobs")
    .select("id, organization_id, entity, file_name, format, headers, rows, row_count, mapping, skip_duplicates, status, stats, error_report, created_at, imported_at, undone_at, purged_at")
    .eq("id", id).maybeSingle();
  if (!row) notFound();
  const entity = row.entity as ImportEntity;
  const job: ImportJob = { ...row, entity, rows: row.rows as unknown as string[][], mapping: row.mapping as Record<string, number | null> };
  const fields = IMPORT_FIELDS[entity];
  const fieldLabel = (k: string) => t(`import.fields.${k}` as MessageKey);
  const errText = (e: string) => {
    const [f, code] = e.split(":");
    return `${f === "client" || f === "values" || f === "db" ? "" : `${fieldLabel(f)}: `}${t(`import.codes.${f === "client" || f === "values" || f === "db" ? `${f}_${code}` : code}` as MessageKey)}`;
  };
  const stats = row.stats as { imported?: number; invalid?: number; duplicates?: number; skipped?: number; limitReached?: boolean; removed?: number; kept?: number };
  const undoUntil = row.imported_at ? new Date(Date.parse(row.imported_at) + 7 * 86_400_000) : null;
  const canUndo = row.status === "imported" && undoUntil !== null && undoUntil.getTime() > new Date().getTime();

  let preview: React.ReactNode = null;
  if (row.status === "draft") {
    const a = await analyzeImport(supabase, job);
    const willImport = a.results.filter((r) => r.values && !(row.skip_duplicates && a.duplicates.has(r.row))).length;
    const sample = a.results.slice(0, 8);
    const shown = fields.filter((f) => job.mapping[f.key] != null);
    preview = (
      <>
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCard label={t("import.statRows")} value={a.results.length} />
          <StatCard label={t("import.statValid")} value={a.valid} />
          <StatCard label={t("import.statInvalid")} value={a.invalid} />
          <StatCard label={t("import.statDuplicates")} value={a.duplicates.size} />
        </div>
        <Card className="min-w-0">
          <CardHeader title={t("import.preview")} description={t("import.previewHint")} />
          <CardBody>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="import-preview">
                <thead><tr className="text-left text-fg-3">
                  <th className="py-2 pr-3 font-medium">{t("import.row")}</th>
                  {shown.map((f) => <th key={f.key} className="py-2 pr-3 font-medium">{fieldLabel(f.key)}</th>)}
                  <th className="py-2 font-medium">{t("import.check")}</th>
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {sample.map((r) => (
                    <tr key={r.row}>
                      <td className="py-2 pr-3 text-fg-3">{r.row}</td>
                      {shown.map((f) => <td key={f.key} className="max-w-48 truncate py-2 pr-3">{job.rows[r.row - 2][job.mapping[f.key]!]}</td>)}
                      <td className="py-2">
                        {!r.values ? <span className="text-danger">{r.errors.map(errText).join("; ")}</span>
                          : a.duplicates.has(r.row) ? <Badge tone="warning">{t(`import.dup.${a.duplicates.get(r.row)}` as MessageKey)}</Badge>
                          : <Badge tone="success">{t("import.ok")}</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {(a.invalid > 0 || a.duplicates.size > 0) && (
              <p className="mt-3 text-sm"><a href={`/app/import/${row.id}/fehlerbericht`} className="text-gold underline">{t("import.downloadReport")}</a></p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody className="space-y-3">
            <p className="text-sm">{t("import.willImport", { count: willImport })}</p>
            <ActionForm action={executeImportAction} submitLabel={t("import.execute")} hidden={{ id: row.id }} />
            <form action={deleteImportJobAction}><input type="hidden" name="id" value={row.id} />
              <Button type="submit" variant="ghost" size="sm">{t("import.discard")}</Button></form>
          </CardBody>
        </Card>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/app/import" className="text-sm text-fg-2 hover:text-gold">← {t("import.title")}</Link>
      <PageHeader title={row.file_name} description={`${t(`import.entities.${entity}` as MessageKey)} · ${row.format.toUpperCase()} · ${t("import.rows", { count: row.row_count })} · ${formatDateTime(row.created_at, locale)}`}
        actions={<Badge tone={TONE[row.status as keyof typeof TONE] ?? "neutral"}>{t(`import.status.${row.status}` as MessageKey)}</Badge>} />

      {row.status === "draft" && (
        <Card>
          <CardHeader title={t("import.mapping")} description={t("import.mappingHint")} />
          <CardBody>
            <ActionForm action={saveMappingAction} submitLabel={t("import.saveMapping")} hidden={{ id: row.id }} variant="secondary">
              <div className="grid gap-3 sm:grid-cols-2">
                {fields.map((f) => (
                  <Field key={f.key} label={`${fieldLabel(f.key)}${f.required ? " *" : ""}`}>{(p) => (
                    <Select {...p} name={`map_${f.key}`} defaultValue={job.mapping[f.key] ?? ""}>
                      <option value="">{t("import.notImported")}</option>
                      {row.headers.map((h, i) => <option key={i} value={i}>{h}{job.rows[0]?.[i] ? ` – ${job.rows[0][i].slice(0, 30)}` : ""}</option>)}
                    </Select>
                  )}</Field>
                ))}
              </div>
              <Checkbox name="skip_duplicates" defaultChecked={row.skip_duplicates} label={t("import.skipDuplicates")} />
            </ActionForm>
          </CardBody>
        </Card>
      )}

      {preview}

      {row.status !== "draft" && (
        <Card>
          <CardBody className="space-y-3 text-sm">
            {row.status === "imported" && <Alert tone="success">{t("import.resultText", { count: stats.imported ?? 0, invalid: stats.invalid ?? 0, skipped: stats.skipped ?? 0 })}</Alert>}
            {stats.limitReached && <Alert tone="warning">{t("import.doneLimit", { count: stats.imported ?? 0 })}</Alert>}
            {row.status === "undone" && row.undone_at && <Alert tone="warning">{t("import.undoneAt", { date: formatDateTime(row.undone_at, locale) })} {t("import.undone", { removed: stats.removed ?? 0, kept: stats.kept ?? 0 })}</Alert>}
            {(row.error_report as unknown[]).length > 0 && <p><a href={`/app/import/${row.id}/fehlerbericht`} className="text-gold underline">{t("import.downloadReport")}</a></p>}
            {canUndo && (
              <>
                <p className="text-fg-2">{t("import.undoHint", { date: formatDateTime(undoUntil!, locale) })}</p>
                <ActionForm action={undoImportAction} submitLabel={t("import.undo")} hidden={{ id: row.id }} variant="secondary" />
              </>
            )}
            {entity === "clients" && row.status === "imported" && <Link href="/app/kunden" className={buttonClasses("ghost", "sm")}>{t("import.toClients")}</Link>}
            {row.purged_at && <p className="text-xs text-fg-3">{t("import.purged")}</p>}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
