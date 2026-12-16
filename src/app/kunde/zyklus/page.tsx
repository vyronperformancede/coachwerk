import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { HealthShareForm } from "@/components/health/share-form";
import { deleteCycleDataAction, deleteCycleEntryAction, enableCycleAction, saveCycleEntryAction, saveCycleSyncAction } from "@/server/health-actions";
import { loadCycleState } from "@/server/cycle-sync";
import { CyclePhaseCard } from "@/components/cycle/phase-card";
import { CYCLE_TYPES } from "@/lib/cycle/phase";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("cycle");
const FLOWS = ["none", "spotting", "light", "medium", "heavy"] as const;

export default async function CyclePage({ searchParams }: PageProps<"/kunde/zyklus">) {
  const { clientId, membership } = await requireClient();
  if (!(await loadOrgFeatures(membership.organizationId)).has("cycle_tracking")) redirect("/kunde");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: settings } = await supabase.from("cycle_settings").select("enabled_at").eq("client_id", clientId).maybeSingle();
  const today = new Date().toISOString().slice(0, 10);
  const month = typeof sp.monat === "string" && /^\d{4}-\d{2}$/.test(sp.monat) ? sp.monat : today.slice(0, 7);
  if (!settings) {
    return (
      <>
        <PageHeader title={t("health.cycleTitle")} description={t("health.cycleSubtitle")} />
        <Card>
          <CardBody className="space-y-3">
            {sp.geloescht === "1" && <Alert tone="success">{t("health.cycleDeleted")}</Alert>}
            <Alert>{t("health.cycleIntro")}</Alert>
            <ActionForm action={enableCycleAction} submitLabel={t("health.cycleEnable")}>
              <Checkbox name="consent" required label={t("health.cycleConsent")} />
            </ActionForm>
          </CardBody>
        </Card>
      </>
    );
  }
  const state = await loadCycleState(clientId, membership.organizationId, today);
  const sync = state?.settings;
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const { data: entries } = await supabase.from("cycle_entries").select("id, entry_date, flow, symptoms, wellbeing, notes").eq("client_id", clientId)
    .gte("entry_date", first).lte("entry_date", last).order("entry_date");
  const byDay = new Map((entries ?? []).map((e) => [e.entry_date, e]));
  const days = Array.from({ length: Number(last.slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const shift = (d: number) => { const x = new Date(Date.UTC(y, m - 1 + d, 1)); return x.toISOString().slice(0, 7); };
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i))));
  return (
    <>
      <PageHeader title={t("health.cycleTitle")} description={t("health.cycleSubtitle")} />
      <div className="space-y-6">
        <Alert tone="warning">{t("health.cycleDisclaimer")}</Alert>
        {state && <CyclePhaseCard state={state} />}
        {sync && (
          <Card data-testid="cycle-sync-settings">
            <CardHeader title={t("cycleSync.settings.title")} description={t("cycleSync.subtitle")} />
            <CardBody className="space-y-3">
              <ActionForm action={saveCycleSyncAction} submitLabel={t("common.save")}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("cycleSync.settings.cycleType")} hint={sync.cycle_type === "irregular" ? t("cycleSync.settings.irregularHint") : undefined}>{(p) => (
                    <Select {...p} name="cycle_type" defaultValue={sync.cycle_type}>
                      {CYCLE_TYPES.map((c) => <option key={c} value={c}>{t(`cycleSync.settings.types.${c}` as MessageKey)}</option>)}
                    </Select>
                  )}</Field>
                  <Field label={t("cycleSync.settings.lastStart")} hint={t("cycleSync.settings.lastStartHint")} optionalLabel={t("common.optional")}>{(p) => (
                    <Input {...p} name="last_period_start" type="date" max={today} defaultValue={sync.last_period_start ?? ""} />
                  )}</Field>
                  <Field label={t("cycleSync.settings.avgLength")} hint={t("cycleSync.settings.avgLengthHint")}>{(p) => (
                    <Input {...p} name="avg_cycle_length" type="number" inputMode="numeric" min={21} max={45} required defaultValue={sync.avg_cycle_length} />
                  )}</Field>
                  <Field label={t("cycleSync.settings.periodLength")}>{(p) => (
                    <Input {...p} name="period_length" type="number" inputMode="numeric" min={2} max={10} required defaultValue={sync.period_length} />
                  )}</Field>
                </div>
                <Checkbox name="adapt_training" defaultChecked={sync.adapt_training} label={t("cycleSync.settings.adaptTraining")} />
                <Checkbox name="adapt_nutrition" defaultChecked={sync.adapt_nutrition} label={t("cycleSync.settings.adaptNutrition")} />
                <Field label={t("cycleSync.settings.lutealKcal")} hint={t("cycleSync.settings.lutealKcalHint")}>{(p) => (
                  <Input {...p} name="luteal_kcal" type="number" inputMode="numeric" min={0} max={300} step={10} required defaultValue={sync.luteal_kcal} className="max-w-32" />
                )}</Field>
                {sync.sync_consent_at
                  ? <p className="text-xs text-fg-3">{t("cycleSync.settings.consentGiven", { date: formatDate(sync.sync_consent_at, locale) })}</p>
                  : <Checkbox name="sync_consent" label={t("cycleSync.settings.consent")} />}
              </ActionForm>
              <p className="text-xs text-fg-3">{t("cycleSync.disclaimer")}</p>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title={t("health.cycleEntry")} />
          <CardBody>
            <ActionForm action={saveCycleEntryAction} submitLabel={t("common.save")}>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("health.fields.date")}>{(p) => <Input {...p} name="entry_date" type="date" required max={today} defaultValue={today} />}</Field>
                <Field label={t("health.fields.flow")} optionalLabel={t("common.optional")}>{(p) => (
                  <Select {...p} name="flow" defaultValue=""><option value="">–</option>{FLOWS.map((f) => <option key={f} value={f}>{t(`health.flows.${f}` as MessageKey)}</option>)}</Select>
                )}</Field>
                <Field label={t("health.fields.wellbeing")} optionalLabel={t("common.optional")}>{(p) => (
                  <Select {...p} name="wellbeing" defaultValue=""><option value="">–</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{t(`health.wellbeing.${n}` as MessageKey)}</option>)}</Select>
                )}</Field>
              </div>
              <Field label={t("health.fields.symptoms")} hint={t("health.fields.symptomsHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="symptoms" maxLength={800} />}</Field>
              <Field label={t("health.fields.notes")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="notes" rows={2} maxLength={1000} />}</Field>
            </ActionForm>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`))} action={
            <div className="flex gap-2">
              <a href={`?monat=${shift(-1)}`} className="inline-flex min-h-11 items-center px-2 text-sm text-gold">{t("health.prevMonth")}</a>
              <a href={`?monat=${shift(1)}`} className="inline-flex min-h-11 items-center px-2 text-sm text-gold">{t("health.nextMonth")}</a>
            </div>
          } />
          <CardBody>
            <div className="grid grid-cols-7 gap-1 text-center text-xs" data-testid="cycle-calendar">
              {weekdays.map((w) => <div key={w} className="py-1 text-fg-3">{w}</div>)}
              {Array.from({ length: lead }, (_, i) => <div key={`e${i}`} />)}
              {days.map((d) => {
                const e = byDay.get(d);
                const flow = e?.flow && e.flow !== "none";
                return (
                  <div key={d} className={`flex aspect-square flex-col items-center justify-center rounded-lg border ${flow ? "border-gold bg-gold/15" : e ? "border-line bg-surface-2" : "border-line"}`}
                    title={e ? [e.flow ? t(`health.flows.${e.flow}` as MessageKey) : null, ...(e.symptoms ?? [])].filter(Boolean).join(", ") : undefined}>
                    <span>{Number(d.slice(8))}</span>
                    {e && <span className="sr-only">{e.flow ? t(`health.flows.${e.flow}` as MessageKey) : t("health.entry")}</span>}
                  </div>
                );
              })}
            </div>
            {(entries ?? []).length > 0 && (
              <ul className="mt-4 divide-y divide-line text-sm">
                {(entries ?? []).map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>{formatDate(e.entry_date, locale)} · {[e.flow ? t(`health.flows.${e.flow}` as MessageKey) : null, e.wellbeing ? t(`health.wellbeing.${e.wellbeing}` as MessageKey) : null, ...(e.symptoms ?? [])].filter(Boolean).join(" · ")}{e.notes ? ` · ${e.notes}` : ""}</span>
                    <form action={deleteCycleEntryAction}><input type="hidden" name="id" value={e.id} /><Button type="submit" variant="ghost" size="sm">{t("health.delete")}</Button></form>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("health.sharesTitle")} description={t("health.cycleSharesHint")} />
          <CardBody><HealthShareForm clientId={clientId} module="cycle" /></CardBody>
        </Card>

        <Card>
          <CardHeader title={t("health.cycleDeleteTitle")} description={t("health.cycleDeleteHint")} />
          <CardBody>
            <ActionForm action={deleteCycleDataAction} submitLabel={t("health.cycleDeleteAll")} variant="secondary">
              <Checkbox name="confirm" required label={t("health.cycleDeleteConfirm")} />
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
