import { redirect } from "next/navigation";
import { Trash2 } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { isoDateInTz } from "@/server/training";
import { loadRecoveryState, recoveryModuleEnabled } from "@/server/recovery";
import { formatSleep, recoveryFor } from "@/lib/recovery/score";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { HealthShareForm } from "@/components/health/share-form";
import { LightDot, RecoveryCard } from "@/components/recovery/recovery-card";
import { SleepCoachCard } from "@/components/recovery/sleep-coach-card";
import { AppleTokenForm } from "@/components/recovery/apple-token";
import { NativeHealthSync } from "@/components/recovery/native-health-sync";
import {
  createRecoveryTokenAction, deleteRecoveryDataAction, deleteRecoveryLogAction, enableRecoveryAction, revokeRecoveryTokenAction,
  saveRecoveryLogAction, saveRecoverySettingsAction,
} from "@/server/recovery-actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("recovery");

export default async function RecoveryPage({ searchParams }: PageProps<"/kunde/erholung">) {
  const { clientId } = await requireClient();
  if (!(await recoveryModuleEnabled())) redirect("/kunde");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const today = isoDateInTz(new Date());
  const state = await loadRecoveryState(clientId, today, { withFeel: true });

  if (!state) {
    return (
      <>
        <PageHeader title={t("recovery.title")} description={t("recovery.subtitle")} />
        <Card>
          <CardBody className="space-y-3">
            {sp.geloescht === "1" && <Alert tone="success">{t("recovery.deleted")}</Alert>}
            <p className="text-sm text-fg-2">{t("recovery.intro")}</p>
            <Alert tone="warning">{t("recovery.disclaimer")}</Alert>
            <ActionForm action={enableRecoveryAction} submitLabel={t("recovery.enable")}>
              <Checkbox name="consent" required label={t("recovery.consent")} />
            </ActionForm>
          </CardBody>
        </Card>
      </>
    );
  }

  const { data: tokenRows } = await supabase.rpc("recovery_token_status", { p_client: clientId });
  const token = tokenRows?.[0] ?? null;
  const recent = [...state.logs].reverse().slice(0, 7);
  const steps = t("recovery.apple.steps").split("|");

  return (
    <>
      <PageHeader title={t("recovery.title")} description={t("recovery.subtitle")} />
      <div className="space-y-6">
        <RecoveryCard state={state} date={today} />
        <SleepCoachCard logs={state.logs} today={today} />

        <Card data-testid="recovery-entry">
          <CardHeader title={t("recovery.entry.title")} description={t("recovery.entry.hint")} />
          <CardBody>
            <ActionForm action={saveRecoveryLogAction} submitLabel={t("common.save")}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("recovery.entry.date")}>{(p) => <Input {...p} name="log_date" type="date" required max={today} defaultValue={today} />}</Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("recovery.entry.sleepH")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="sleep_h" type="number" inputMode="numeric" min={0} max={18} defaultValue={state.today?.sleep_minutes != null ? Math.floor(state.today.sleep_minutes / 60) : ""} />}</Field>
                  <Field label={t("recovery.entry.sleepM")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="sleep_m" type="number" inputMode="numeric" min={0} max={59} defaultValue={state.today?.sleep_minutes != null ? state.today.sleep_minutes % 60 : ""} />}</Field>
                </div>
                <Field label={t("recovery.entry.restingHr")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="resting_hr" type="number" inputMode="numeric" min={25} max={140} defaultValue={state.today?.resting_hr ?? ""} />}</Field>
                <Field label={t("recovery.entry.hrv")} hint={t("recovery.entry.hrvHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="hrv_ms" type="number" inputMode="numeric" min={5} max={300} defaultValue={state.today?.hrv_ms ?? ""} />}</Field>
              </div>
            </ActionForm>
            {recent.length > 0 ? (
              <ul className="mt-4 divide-y divide-line text-sm" data-testid="recovery-log-list">
                {recent.map((l) => {
                  const light = recoveryFor(l, state.logs, l.log_date).light;
                  return (
                    <li key={l.log_date} className="flex items-center justify-between gap-2 py-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <LightDot light={light} size="sm" label={light ? t(`recovery.lights.${light}`) : "–"} />
                        <span className="[overflow-wrap:anywhere]">
                          {formatDate(l.log_date, locale)} · {[
                            l.sleep_minutes != null ? `${t("recovery.metrics.sleep")} ${formatSleep(l.sleep_minutes)}` : null,
                            l.resting_hr != null ? `${t("recovery.metrics.rhr")} ${t("recovery.units.bpm", { value: l.resting_hr })}` : null,
                            l.hrv_ms != null ? `${t("recovery.metrics.hrv")} ${t("recovery.units.ms", { value: l.hrv_ms })}` : null,
                          ].filter(Boolean).join(" · ")} <span className="text-fg-3">({t(l.source === "apple_health" ? "recovery.sources.apple_health" : "recovery.sources.manual")})</span>
                        </span>
                      </span>
                      <form action={deleteRecoveryLogAction} className="shrink-0"><input type="hidden" name="log_date" value={l.log_date} /><Button type="submit" variant="ghost" size="sm" aria-label={`${t("recovery.delete")}: ${formatDate(l.log_date, locale)}`} title={t("recovery.delete")}><Trash2 className="size-4" aria-hidden /></Button></form>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-4 text-sm text-fg-3">{t("recovery.historyEmpty")}</p>}
          </CardBody>
        </Card>

        <NativeHealthSync />

        <Card data-testid="recovery-apple">
          <CardHeader title={t("recovery.apple.title")} description={t("recovery.apple.lead")} />
          <CardBody className="space-y-4 text-sm">
            {token && (
              <div className="space-y-1 text-fg-2">
                <p>{t("recovery.apple.active", { date: formatDate(token.created_at, locale) })}</p>
                <p className="text-fg-3">{token.last_used_at ? t("recovery.apple.lastUsed", { date: formatDateTime(token.last_used_at, locale) }) : t("recovery.apple.neverUsed")}</p>
              </div>
            )}
            <AppleTokenForm action={createRecoveryTokenAction} hasToken={!!token} />
            {token && <form action={revokeRecoveryTokenAction}><Button type="submit" variant="ghost" size="sm">{t("recovery.apple.revoke")}</Button></form>}
            <details className="rounded-lg border border-line p-3">
              <summary className="cursor-pointer font-medium">{t("recovery.apple.stepsTitle")}</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-fg-2">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            </details>
            <p className="text-xs text-fg-3">{t("recovery.apple.note")}</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("recovery.integrations.title")} />
          <CardBody><p className="text-sm text-fg-2">{t("recovery.integrations.text")}</p></CardBody>
        </Card>

        <Card data-testid="recovery-settings">
          <CardHeader title={t("recovery.settings.title")} />
          <CardBody className="space-y-2">
            <ActionForm action={saveRecoverySettingsAction} submitLabel={t("common.save")} variant="secondary">
              <Checkbox name="adapt_training" defaultChecked={state.settings.adapt_training} label={t("recovery.settings.adapt")} />
              <p className="text-xs text-fg-3">{t("recovery.settings.adaptHint")}</p>
            </ActionForm>
            <p className="text-xs text-fg-3">{t("recovery.settings.consentGiven", { date: formatDate(state.settings.consent_at, locale) })}</p>
            <p className="text-xs text-fg-3">{t("recovery.disclaimer")}</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("health.sharesTitle")} description={t("recovery.sharesHint")} />
          <CardBody><HealthShareForm clientId={clientId} module="recovery" /></CardBody>
        </Card>

        <Card>
          <CardHeader title={t("recovery.deleteTitle")} description={t("recovery.deleteHint")} />
          <CardBody>
            <ActionForm action={deleteRecoveryDataAction} submitLabel={t("recovery.deleteAll")} variant="secondary">
              <Checkbox name="confirm" required label={t("recovery.deleteConfirm")} />
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
