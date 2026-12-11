import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { requireSuperAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { FEATURES } from "@/server/billing";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { PlanForm } from "@/components/admin/plan-form";
import { savePricesPublishedAction } from "@/server/admin-actions";
import { verifyStripePrice, type StripePriceCheck } from "@/server/plan-prices";
import { stripeConfig } from "@/lib/stripe";
import { formatMoney } from "@/i18n/format";
import { archiveAddonAction, deletePriceVariantAction, saveAddonAction, savePriceVariantAction } from "@/server/plan-extras-actions";

const euro = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
const ADDON_FEATURES = FEATURES.filter((f) => f !== "core");

type Addon = {
  id: string; key: string; name: string; description: string | null; extra_active_clients: number; extra_staff: number; extra_storage_mb: number;
  extra_video_storage_mb: number; extra_ai_requests_month: number; extra_api_requests_day: number; features: string[]; amount_cents: number | null; interval: string;
};
type Variant = {
  id: string; plan_id: string; interval: "month" | "year"; kind: "intro" | "legacy"; label: string; amount_cents: number | null;
  stripe_price_id: string | null; starts_at: string | null; ends_at: string | null; is_active: boolean; note: string | null;
};

export default async function AdminPlansPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: plans }, { data: addons }, { data: variants }, { data: published }] = await Promise.all([
    supabase.from("subscription_plans")
      .select("id, key, name, description, max_active_clients, max_staff, storage_mb, video_storage_mb, ai_requests_month, api_requests_day, features, audience, sort, is_public, contact_sales, plan_prices(interval, amount_cents, stripe_price_id)")
      .is("archived_at", null).order("sort"),
    supabase.from("plan_addons").select("id, key, name, description, extra_active_clients, extra_staff, extra_storage_mb, extra_video_storage_mb, extra_ai_requests_month, extra_api_requests_day, features, amount_cents, interval")
      .is("archived_at", null).order("name"),
    supabase.from("plan_price_variants").select("id, plan_id, interval, kind, label, amount_cents, stripe_price_id, starts_at, ends_at, is_active, note").order("created_at"),
    supabase.rpc("billing_prices_published"),
  ]);
  // Stripe-Abgleich der Standardpreise (gleiche Prüfung wie im Checkout)
  const stripeOn = stripeConfig().configured;
  const checks = await Promise.all((plans ?? []).filter((p) => !p.contact_sales).flatMap((p) =>
    (["month", "year"] as const).map(async (iv) => {
      const row = p.plan_prices.find((x) => x.interval === iv);
      const check: StripePriceCheck | null = row?.amount_cents != null && stripeOn
        ? await verifyStripePrice(row.stripe_price_id, { amountCents: row.amount_cents, currency: "EUR", interval: iv })
        : null;
      return { plan: p.name, key: `${p.id}:${iv}`, iv, amount: row?.amount_cents ?? null, stripeId: row?.stripe_price_id ?? null, check };
    })));

  const addonFields = (a?: Addon) => (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("admin.key")} hint={t("planExtras.keyHint")}>{(p) => <Input {...p} name="key" required pattern="[a-z0-9_]{2,40}" defaultValue={a?.key} />}</Field>
        <Field label={t("admin.fields.name")}>{(p) => <Input {...p} name="name" required maxLength={80} defaultValue={a?.name} />}</Field>
      </div>
      <Field label={t("admin.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={2} maxLength={1000} defaultValue={a?.description ?? ""} />}</Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("planExtras.fields.extraClients")}>{(p) => <Input {...p} name="extra_active_clients" type="number" min={0} defaultValue={a?.extra_active_clients ?? 0} />}</Field>
        <Field label={t("planExtras.fields.extraStaff")}>{(p) => <Input {...p} name="extra_staff" type="number" min={0} defaultValue={a?.extra_staff ?? 0} />}</Field>
        <Field label={t("planExtras.fields.extraStorage")}>{(p) => <Input {...p} name="extra_storage_mb" type="number" min={0} defaultValue={a?.extra_storage_mb ?? 0} />}</Field>
        <Field label={t("planExtras.fields.extraVideo")}>{(p) => <Input {...p} name="extra_video_storage_mb" type="number" min={0} defaultValue={a?.extra_video_storage_mb ?? 0} />}</Field>
        <Field label={t("planExtras.fields.extraAi")}>{(p) => <Input {...p} name="extra_ai_requests_month" type="number" min={0} defaultValue={a?.extra_ai_requests_month ?? 0} />}</Field>
        <Field label={t("planExtras.fields.extraApi")}>{(p) => <Input {...p} name="extra_api_requests_day" type="number" min={0} defaultValue={a?.extra_api_requests_day ?? 0} />}</Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-fg">{t("planExtras.fields.features")}</legend>
        <div className="grid sm:grid-cols-2">
          {ADDON_FEATURES.map((f) => <Checkbox key={f} name="features" value={f} defaultChecked={a?.features.includes(f)} label={t(`billing.features.${f}` as MessageKey)} />)}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("planExtras.fields.amount")} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="amount_cents" inputMode="decimal" defaultValue={euro(a?.amount_cents)} />}</Field>
        <Field label={t("planExtras.fields.interval")}>{(p) => (
          <Select {...p} name="interval" defaultValue={a?.interval ?? "month"}>
            {(["month", "year", "once"] as const).map((iv) => <option key={iv} value={iv}>{t(`planExtras.intervals.${iv}`)}</option>)}
          </Select>
        )}</Field>
      </div>
    </>
  );

  const variantFields = (planId: string, v?: Variant) => (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("planExtras.fields.kind")}>{(p) => (
          <Select {...p} name="kind" defaultValue={v?.kind ?? "intro"}>
            <option value="intro">{t("planExtras.kinds.intro")}</option>
            <option value="legacy">{t("planExtras.kinds.legacy")}</option>
          </Select>
        )}</Field>
        <Field label={t("planExtras.fields.interval")}>{(p) => (
          <Select {...p} name="interval" defaultValue={v?.interval ?? "month"}>
            <option value="month">{t("billing.monthly")}</option>
            <option value="year">{t("billing.yearly")}</option>
          </Select>
        )}</Field>
        <Field label={t("planExtras.fields.label")}>{(p) => <Input {...p} name="label" required maxLength={80} defaultValue={v?.label} />}</Field>
        <Field label={t("planExtras.fields.amount")} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="amount_cents" inputMode="decimal" defaultValue={euro(v?.amount_cents)} />}</Field>
        <Field label={t("admin.fields.stripePrice")} hint={t("admin.fields.emptyOpen")}>{(p) => <Input {...p} name="stripe_price_id" pattern="price_[A-Za-z0-9]+" defaultValue={v?.stripe_price_id ?? ""} />}</Field>
        <div />
        <Field label={t("planExtras.fields.startsOn")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="starts_on" type="date" defaultValue={day(v?.starts_at ?? null)} />}</Field>
        <Field label={t("planExtras.fields.endsOn")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="ends_on" type="date" defaultValue={day(v?.ends_at ?? null)} />}</Field>
      </div>
      <Field label={t("planExtras.fields.note")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="note" maxLength={500} defaultValue={v?.note ?? ""} />}</Field>
      <Checkbox name="is_active" defaultChecked={v?.is_active} label={t("planExtras.fields.active")} />
      <input type="hidden" name="plan_id" value={planId} />
    </>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("admin.plans")} description={t("admin.plansText")} />
      <Alert tone="warning">{t("admin.pricesNotice")}</Alert>

      <Card>
        <CardHeader title={t("admin.pricing.checkTitle")} description={t("admin.pricing.checkText")} />
        <CardBody>
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-fg-3">
                <tr>
                  {(["plan", "interval", "amount", "stripeAmount", "stripeId", "result"] as const).map((h) => <th key={h} scope="col" className="p-2 font-medium">{t(`admin.pricing.${h}`)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {checks.map((c) => (
                  <tr key={c.key} data-check={c.check?.ok ? "ok" : "fail"}>
                    <td className="p-2 text-fg">{c.plan}</td>
                    <td className="p-2">{t(c.iv === "month" ? "billing.monthly" : "billing.yearly")}</td>
                    <td className="p-2 tabular-nums">{c.amount == null ? "–" : formatMoney(c.amount, locale)}</td>
                    <td className="p-2 tabular-nums">{c.check?.stripe?.amountCents != null ? t("admin.pricing.stripeFacts", { price: formatMoney(c.check.stripe.amountCents, locale, c.check.stripe.currency), interval: c.check.stripe.interval === "year" ? t("billing.yearly") : c.check.stripe.interval === "month" ? t("billing.monthly") : "–", mode: t(c.check.stripe.livemode ? "admin.pricing.live" : "admin.pricing.test") }) : "–"}</td>
                    <td className="p-2 font-mono text-xs">{c.stripeId ?? "–"}</td>
                    <td className="p-2">
                      {!stripeOn ? <Badge>{t("admin.pricing.notConfigured")}</Badge>
                        : c.check?.ok ? <Badge tone="success">{t("admin.pricing.ok")}</Badge>
                        : <Badge tone="danger">{(c.check && !c.check.ok ? c.check.issues : ["missing" as const]).map((i) => t(`admin.pricing.issues.${i}`)).join(", ")}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("admin.pricing.publishTitle")} description={t("admin.pricing.publishText")} />
        <CardBody className="space-y-3">
          <Badge tone={published ? "success" : "neutral"}>{t(published ? "admin.pricing.published" : "admin.pricing.unpublished")}</Badge>
          <ActionForm action={savePricesPublishedAction} submitLabel={t("common.save")} variant="secondary">
            <Checkbox name="published" defaultChecked={published === true} label={t("admin.pricing.publishLabel")} />
          </ActionForm>
        </CardBody>
      </Card>
      {(plans ?? []).map((p) => {
        const price = (iv: "month" | "year") => p.plan_prices.find((x) => x.interval === iv);
        return (
          <PlanForm key={p.id} plan={{
            id: p.id, key: p.key, name: p.name, description: p.description ?? "", max_active_clients: p.max_active_clients, max_staff: p.max_staff,
            storage_mb: p.storage_mb, video_storage_mb: p.video_storage_mb, ai_requests_month: p.ai_requests_month, api_requests_day: p.api_requests_day,
            features: p.features, audience: p.audience, sort: p.sort, is_public: p.is_public, contact_sales: p.contact_sales,
            month_amount: euro(price("month")?.amount_cents), month_stripe: price("month")?.stripe_price_id ?? "",
            year_amount: euro(price("year")?.amount_cents), year_stripe: price("year")?.stripe_price_id ?? "",
          }} />
        );
      })}

      <section aria-labelledby="variants-h" className="space-y-3">
        <h2 id="variants-h" className="text-lg font-semibold text-fg">{t("planExtras.variants")}</h2>
        <p className="text-sm text-fg-2">{t("planExtras.variantsText")}</p>
        {(plans ?? []).filter((p) => !p.contact_sales).map((p) => {
          const list = ((variants ?? []) as Variant[]).filter((v) => v.plan_id === p.id);
          return (
            <Card key={p.id} role="group" aria-label={`${t("planExtras.variants")}: ${p.name}`}>
              <CardHeader title={p.name} />
              <CardBody className="space-y-3">
                {list.map((v) => (
                  <details key={v.id} className="rounded-lg border border-line p-3">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-fg">{v.label}</span>
                      <Badge tone={v.kind === "intro" ? "info" : "gold"}>{t(`planExtras.kinds.${v.kind}`)}</Badge>
                      <Badge>{t(v.interval === "month" ? "billing.monthly" : "billing.yearly")}</Badge>
                      <Badge tone={v.is_active ? "success" : "neutral"}>{t(v.is_active ? "planExtras.active" : "planExtras.inactive")}</Badge>
                    </summary>
                    <div className="mt-3 space-y-3">
                      <ActionForm action={savePriceVariantAction} submitLabel={t("common.save")} variant="secondary" hidden={{ id: v.id }}>
                        {variantFields(p.id, v)}
                      </ActionForm>
                      <ActionForm action={deletePriceVariantAction} submitLabel={t("planExtras.deleteVariant")} variant="secondary" hidden={{ id: v.id }} />
                    </div>
                  </details>
                ))}
                <details className="rounded-lg border border-dashed border-line p-3">
                  <summary className="cursor-pointer text-sm font-medium text-gold">{t("planExtras.newVariant")}</summary>
                  <div className="mt-3">
                    <ActionForm action={savePriceVariantAction} submitLabel={t("planExtras.createVariant")} resetOnSuccess>
                      {variantFields(p.id)}
                    </ActionForm>
                  </div>
                </details>
              </CardBody>
            </Card>
          );
        })}
      </section>

      <section aria-labelledby="addons-h" className="space-y-3">
        <h2 id="addons-h" className="text-lg font-semibold text-fg">{t("planExtras.addons")}</h2>
        <p className="text-sm text-fg-2">{t("planExtras.addonsText")}</p>
        {((addons ?? []) as Addon[]).map((a) => (
          <Card key={a.id}>
            <CardHeader title={a.name} description={`${t("admin.key")}: ${a.key}`} />
            <CardBody className="space-y-3">
              <ActionForm action={saveAddonAction} submitLabel={t("common.save")} variant="secondary" hidden={{ id: a.id }}>
                {addonFields(a)}
              </ActionForm>
              <ActionForm action={archiveAddonAction} submitLabel={t("planExtras.archiveAddon")} variant="secondary" hidden={{ id: a.id }} />
            </CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader title={t("planExtras.newAddon")} />
          <CardBody>
            <ActionForm action={saveAddonAction} submitLabel={t("planExtras.createAddon")} resetOnSuccess>
              {addonFields()}
            </ActionForm>
          </CardBody>
        </Card>
      </section>
    </div>
  );
}
