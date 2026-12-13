"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { savePlanAction } from "@/server/admin-actions";
import { CONSUMER_FEATURES, FEATURES } from "@/lib/plan-features";

const CONSUMER_KEYS = CONSUMER_FEATURES;
// Alle Tarif-Funktionen außer "core" (immer enthalten). Aus FEATURES abgeleitet, damit beim Speichern keine
// Funktion verloren geht, die hier fehlt (so ging "marketplace" bei Business/Enterprise verloren).
const FEATURE_KEYS = FEATURES.filter((f) => f !== "core");

export interface PlanValues {
  id: string; key: string; name: string; description: string; max_active_clients: number | null; max_staff: number | null; storage_mb: number | null;
  video_storage_mb: number | null; ai_requests_month: number | null; api_requests_day: number | null;
  features: string[]; audience: string; sort: number; is_public: boolean; contact_sales: boolean;
  month_amount: string; month_stripe: string; year_amount: string; year_stripe: string;
}

export function PlanForm({ plan }: { plan: PlanValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(savePlanAction, initialState);
  const keep = useKeepForm(action, state);
  const num = (v: number | null) => (v == null ? "" : String(v));
  return (
    <Card>
      <CardHeader title={plan.name} description={`${t("admin.key")}: ${plan.key} · ${t(plan.audience === "consumer" ? "admin.audience.consumer" : "admin.audience.coach")}`} />
      <CardBody>
        <form {...keep} className="space-y-4" aria-label={plan.name}>
          <input type="hidden" name="id" value={plan.id} />
          <FormError error={state.error} />
          {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field label={t("admin.fields.name")}>{(p) => <Input {...p} name="name" defaultValue={plan.name} required maxLength={80} />}</Field>
            <Field label={t("admin.sort")}>{(p) => <Input {...p} name="sort" type="number" min={0} max={1000} defaultValue={plan.sort} />}</Field>
          </div>
          <Field label={t("admin.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={2} maxLength={2000} defaultValue={plan.description} />}</Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("admin.fields.maxClients")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="max_active_clients" type="number" min={0} defaultValue={num(plan.max_active_clients)} />}</Field>
            <Field label={t("admin.fields.maxStaff")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="max_staff" type="number" min={1} defaultValue={num(plan.max_staff)} />}</Field>
            <Field label={t("admin.fields.storage")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="storage_mb" type="number" min={0} defaultValue={num(plan.storage_mb)} />}</Field>
            <Field label={t("planExtras.fields.videoStorage")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="video_storage_mb" type="number" min={0} defaultValue={num(plan.video_storage_mb)} />}</Field>
            <Field label={t("planExtras.fields.aiRequests")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="ai_requests_month" type="number" min={0} defaultValue={num(plan.ai_requests_month)} />}</Field>
            <Field label={t("planExtras.fields.apiRequests")} hint={t("admin.fields.emptyUnlimited")}>{(p) => <Input {...p} name="api_requests_day" type="number" min={0} defaultValue={num(plan.api_requests_day)} />}</Field>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-fg">{t("admin.fields.features")}</legend>
            {plan.audience !== "consumer" && <p className="text-xs text-fg-3">{t("billing.features.core")}</p>}
            <div className="grid sm:grid-cols-2">
              {(plan.audience === "consumer" ? CONSUMER_KEYS : FEATURE_KEYS).map((f) => <Checkbox key={f} name="features" value={f} defaultChecked={plan.features.includes(f)} label={t(`billing.features.${f}` as MessageKey)} />)}
            </div>
          </fieldset>
          <div className="grid sm:grid-cols-2">
            <Checkbox name="is_public" defaultChecked={plan.is_public} label={t("admin.fields.public")} />
            <Checkbox name="contact_sales" defaultChecked={plan.contact_sales} label={t("admin.fields.contactSales")} />
          </div>
          {!plan.contact_sales && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`${t("admin.fields.priceMonth")} (EUR)`} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="month_amount" inputMode="decimal" defaultValue={plan.month_amount} />}</Field>
              <Field label={`${t("admin.fields.stripePrice")} (${t("billing.monthly")})`} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="month_stripe" defaultValue={plan.month_stripe} pattern="price_[A-Za-z0-9]+" />}</Field>
              <Field label={`${t("admin.fields.priceYear")} (EUR)`} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="year_amount" inputMode="decimal" defaultValue={plan.year_amount} />}</Field>
              <Field label={`${t("admin.fields.stripePrice")} (${t("billing.yearly")})`} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="year_stripe" defaultValue={plan.year_stripe} pattern="price_[A-Za-z0-9]+" />}</Field>
            </div>
          )}
          <Button type="submit" loading={pending}>{t("common.save")}</Button>
        </form>
      </CardBody>
    </Card>
  );
}
