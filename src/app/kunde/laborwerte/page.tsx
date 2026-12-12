import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { HealthShareForm } from "@/components/health/share-form";
import { deleteLabResultAction, saveLabResultAction } from "@/server/health-actions";
import { labAiState } from "@/server/lab-ai";
import { LabImport } from "@/components/health/lab-import";
import { LabInfo } from "@/components/health/lab-info";
import { LabAiConsentForm } from "@/components/health/lab-ai-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("labValues");

export default async function LabValuesPage() {
  const { clientId, membership } = await requireClient();
  if (!(await loadOrgFeatures(membership.organizationId)).has("lab_values")) redirect("/kunde");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: results } = await supabase.from("lab_results").select("id, measured_on, marker, value, value_text, unit, ref_low, ref_high, ref_text, lab_name, notes, file_id")
    .eq("client_id", clientId).order("marker").order("measured_on", { ascending: false }).limit(1000);
  const markers = new Map<string, NonNullable<typeof results>>();
  for (const r of results ?? []) markers.set(r.marker, [...(markers.get(r.marker) ?? []), r]);
  const today = new Date().toISOString().slice(0, 10);
  // KI-Auslesen nur, wenn alle Schranken offen sind; ohne Einwilligung wird diese angeboten
  const aiState = await labAiState(membership.organizationId, membership.kind === "personal");
  const relation = (r: { value: number | null; ref_low: number | null; ref_high: number | null }) =>
    r.value == null ? null : r.ref_low != null && r.value < r.ref_low ? "below" : r.ref_high != null && r.value > r.ref_high ? "above" : r.ref_low != null || r.ref_high != null ? "within" : null;
  return (
    <>
      <PageHeader title={t("health.labTitle")} description={t("health.labSubtitle")} actions={
        (results ?? []).length > 0 ? <a href="/kunde/laborwerte/export" className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm hover:border-gold/60">{t("health.export")}</a> : undefined
      } />
      <div className="space-y-6">
        <Alert tone="warning">{t("health.labDisclaimer")}</Alert>
        {(aiState === "ready" || aiState === "no_consent") && (
          <Card id="befund-auslesen">
            <CardHeader title={t("health.ai.title")} description={aiState === "no_consent" ? t("health.ai.consentText") : undefined} />
            <CardBody>{aiState === "ready" ? <LabImport locale={locale} today={today} /> : <LabAiConsentForm />}</CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title={t("health.addValue")} />
          <CardBody>
            <ActionForm action={saveLabResultAction} submitLabel={t("common.save")} resetOnSuccess>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("health.fields.date")}>{(p) => <Input {...p} name="measured_on" type="date" required max={today} defaultValue={today} />}</Field>
                <Field label={t("health.fields.marker")}>{(p) => <Input {...p} name="marker" required maxLength={80} placeholder={t("health.fields.markerPlaceholder")} />}</Field>
                <Field label={t("health.fields.unit")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="unit" maxLength={20} />}</Field>
                <Field label={t("health.fields.value")} hint={t("health.fields.valueHint")}>{(p) => <Input {...p} name="value" inputMode="decimal" />}</Field>
                <Field label={t("health.fields.valueText")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="value_text" maxLength={80} />}</Field>
                <Field label={t("health.fields.lab")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="lab_name" maxLength={120} />}</Field>
                <Field label={t("health.fields.refLow")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="ref_low" inputMode="decimal" />}</Field>
                <Field label={t("health.fields.refHigh")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="ref_high" inputMode="decimal" />}</Field>
                <Field label={t("health.fields.refText")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="ref_text" maxLength={80} />}</Field>
              </div>
              <Field label={t("health.fields.notes")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="notes" rows={2} maxLength={1000} />}</Field>
              <Field label={t("health.fields.file")} hint={t("health.fields.fileHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" />}</Field>
            </ActionForm>
          </CardBody>
        </Card>

        {[...markers.entries()].map(([marker, rows]) => (
          <Card key={marker}>
            <CardHeader title={<span className="inline-flex items-center gap-1">{marker}<LabInfo marker={marker} /></span>} description={rows[0].unit ?? undefined} />
            <CardBody className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-fg-3"><tr><th className="py-1 pr-3 font-medium">{t("health.fields.date")}</th><th className="pr-3 font-medium">{t("health.fields.value")}</th><th className="pr-3 font-medium">{t("health.reference")}</th><th className="pr-3 font-medium">{t("health.fields.source")}</th><th><span className="sr-only">{t("health.actions")}</span></th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => {
                    const rel = relation(r);
                    return (
                      <tr key={r.id}>
                        <td className="py-2 pr-3">{formatDate(r.measured_on, locale)}</td>
                        <td className="pr-3">{r.value ?? r.value_text} {r.unit ?? ""} {rel && rel !== "within" && <Badge tone="warning" className="ml-1">{t(rel === "below" ? "health.below" : "health.above")}</Badge>}</td>
                        <td className="pr-3 text-fg-3">{r.ref_text ?? (r.ref_low != null || r.ref_high != null ? `${r.ref_low ?? "…"} – ${r.ref_high ?? "…"}` : "–")}</td>
                        <td className="pr-3 text-fg-3">{r.lab_name ?? ""}{r.file_id && <a href={`/api/files/${r.file_id}`} className="ml-1 text-gold underline">{t("health.report")}</a>}</td>
                        <td><form action={deleteLabResultAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="ghost" size="sm">{t("health.delete")}</Button></form></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardBody>
          </Card>
        ))}

        <Card>
          <CardHeader title={t("health.sharesTitle")} description={t("health.labSharesHint")} />
          <CardBody><HealthShareForm clientId={clientId} module="lab" /></CardBody>
        </Card>
      </div>
    </>
  );
}
