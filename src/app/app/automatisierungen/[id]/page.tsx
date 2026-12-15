import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { splitWait, type Condition, type FlowStep } from "@/lib/automations";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { AutomationForm } from "@/components/automations/automation-forms";
import { pageMetadata } from "@/lib/page-meta";
import { automationDisplayName } from "@/lib/automations/system-names";

export const generateMetadata = () => pageMetadata("automation");

type Preview = {
  conditions_ok: boolean;
  conditions: { condition: Condition; ok: boolean }[];
  steps: { index: number; type: FlowStep["type"]; runs: boolean; reason: string | null; after_hours: number }[];
};

export default async function AutomationPage({ params, searchParams }: PageProps<"/app/automatisierungen/[id]">) {
  const { membership } = await requirePermission("automations.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sp = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: a }, { data: groups }, { data: clients }] = await Promise.all([
    supabase.from("automations").select("id, name, trigger, enabled, is_system, config, actions, conditions").eq("id", id).maybeSingle(),
    supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name"),
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", membership.organizationId).is("archived_at", null).order("first_name").limit(300),
  ]);
  if (!a) notFound();
  const testClient = typeof sp.probelauf === "string" && /^[0-9a-f-]{36}$/.test(sp.probelauf) ? sp.probelauf : null;
  let preview: Preview | null = null;
  let previewError = false;
  if (testClient) {
    const { data, error } = await supabase.rpc("automation_preview", { p_automation: id, p_client: testClient });
    if (error) previewError = true; else preview = data as unknown as Preview;
  }
  const condLabel = (c: Condition) => {
    const g = c.kind === "client_group" ? groups?.find((x) => x.id === c.value)?.name ?? "–" : null;
    const v = g ?? (c.kind === "client_status" ? t(`automationFlow.statuses.${c.value}` as MessageKey)
      : c.kind === "client_tag" ? c.value : t(c.value === "true" ? "automationFlow.yes" : "automationFlow.no"));
    return `${c.negate ? t("automationFlow.not") + " " : ""}${t(`automationFlow.kinds.${c.kind}` as MessageKey)}: ${v}`;
  };
  const steps = a.actions as unknown as FlowStep[];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/app/automatisierungen" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("automations.title")}</Link>
      <PageHeader title={automationDisplayName(a, t)} description={t(`automations.triggers.${a.trigger}`)} />
      {sp.gespeichert === "1" && <Alert tone="success">{t("automations.saved")}</Alert>}
      <Card><CardBody>
        <AutomationForm groups={groups ?? []} initial={{
          id: a.id, name: a.name, trigger: a.trigger, enabled: a.enabled, isSystem: a.is_system, config: a.config as Record<string, number>,
          actions: steps, conditions: a.conditions as unknown as Condition[],
        }} />
      </CardBody></Card>

      <Card>
        <CardHeader title={t("automationFlow.test.title")} description={t("automationFlow.test.hint")} />
        <CardBody className="space-y-4">
          {(clients ?? []).length === 0 ? <p className="text-sm text-fg-3">{t("automationFlow.test.noClients")}</p> : (
            <form method="get" className="flex flex-wrap items-end gap-2">
              <Field label={t("automationFlow.test.client")}>{(p) => (
                <Select {...p} name="probelauf" defaultValue={testClient ?? ""} required>
                  <option value="" disabled>{t("automationFlow.test.choose")}</option>
                  {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{`${c.first_name} ${c.last_name ?? ""}`.trim()}</option>)}
                </Select>
              )}</Field>
              <Button type="submit" variant="secondary">{t("automationFlow.test.run")}</Button>
            </form>
          )}
          {previewError && <Alert tone="danger">{t("errors.forbidden")}</Alert>}
          {preview && (
            <div className="space-y-3" data-testid="automation-preview">
              <Alert tone={preview.conditions_ok ? "success" : "warning"}>{t(preview.conditions_ok ? "automationFlow.test.conditionsOk" : "automationFlow.test.conditionsFail")}</Alert>
              {preview.conditions.length > 0 && (
                <ul className="space-y-1 text-sm">
                  {preview.conditions.map((c, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2"><Badge tone={c.ok ? "success" : "warning"}>{t(c.ok ? "automationFlow.test.met" : "automationFlow.test.notMet")}</Badge>{condLabel(c.condition)}</li>
                  ))}
                </ul>
              )}
              <ol className="space-y-1 text-sm">
                {preview.steps.map((s) => {
                  const w = s.type === "wait" ? splitWait(steps[s.index]?.hours ?? 0) : null;
                  const after = splitWait(s.after_hours);
                  return (
                    <li key={s.index} className="flex flex-wrap items-center gap-2">
                      <Badge tone={s.runs ? "success" : "neutral"}>{s.runs ? t("automationFlow.test.wouldRun") : t(`automationFlow.test.reasons.${s.reason ?? "conditions"}` as MessageKey)}</Badge>
                      <span>{t("automationFlow.step", { n: s.index + 1 })} · {t(`automations.actions.${s.type}` as MessageKey)}
                        {w && ` (${w.amount} ${t(w.unit === "days" ? "automationFlow.days" : "automationFlow.hours")})`}</span>
                      {s.runs && s.type !== "wait" && s.after_hours > 0 && <span className="text-xs text-fg-3">{t("automationFlow.test.after", { amount: after.amount, unit: t(after.unit === "days" ? "automationFlow.days" : "automationFlow.hours") })}</span>}
                    </li>
                  );
                })}
              </ol>
              <p className="text-xs text-fg-3">{t("automationFlow.test.nothingSent")}</p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
