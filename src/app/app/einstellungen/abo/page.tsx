import type { Metadata } from "next";
import { Check } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { FEATURES, loadBillingInvoices, loadEntitlements, loadPlans } from "@/server/billing";
import { stripeConfig } from "@/lib/stripe";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader, type BadgeTone } from "@/components/ui/feedback";
import { CheckoutButton, PortalButton } from "@/components/billing/billing-buttons";

export const metadata: Metadata = { title: "Abo & Tarif" };

const statusTone: Record<string, BadgeTone> = { trialing: "info", active: "success", past_due: "warning", unpaid: "danger", canceled: "neutral", expired: "danger", paused: "neutral" };

function Meter({ label, used, max, unlimited, format, hint }: { label: string; used: number; max: number | null; unlimited?: boolean; format: (n: number) => string; hint?: string }) {
  const pct = !unlimited && max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg">{label}</span>
        <span className="text-fg-2 tabular-nums">{format(used)}{unlimited || max == null ? "" : ` / ${format(max)}`}</span>
      </div>
      {!unlimited && max != null && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg-2" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={used}>
          <div className={`h-full rounded-full ${pct >= 100 ? "bg-danger" : pct >= 80 ? "bg-warning" : "bg-gold"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {hint && <p className="mt-1 text-xs text-fg-2">{hint}</p>}
    </div>
  );
}

export default async function BillingPage({ searchParams }: PageProps<"/app/einstellungen/abo">) {
  const { membership } = await requirePermission("billing.manage");
  const sp = await searchParams;
  const { t, locale } = await getT();
  const [ent, plans, invoices] = await Promise.all([loadEntitlements(membership.organizationId), loadPlans(), loadBillingInvoices(membership.organizationId)]);
  const cfg = stripeConfig();
  const status = ent?.status ?? "none";
  const feature = typeof sp.funktion === "string" && (FEATURES as readonly string[]).includes(sp.funktion) ? sp.funktion : null;
  const mb = (n: number) => `${formatNumber(n, locale)} MB`;
  const hasLiveSubscription = !!ent?.hasStripe && !["canceled", "incomplete_expired", "expired"].includes(status);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("billing.title")} description={t("billing.subtitle")} />
      {sp.checkout === "erfolg" && <Alert tone="success">{t("billing.checkoutSuccess")}</Alert>}
      {sp.checkout === "abgebrochen" && <Alert tone="info">{t("billing.checkoutCancelled")}</Alert>}
      {feature && <Alert tone="warning" title={t("billing.featureLocked")}>{t(`billing.features.${feature}` as MessageKey)}</Alert>}
      {!cfg.configured && <Alert tone="info">{t("billing.notConfiguredInfo")}</Alert>}
      {cfg.configured && !cfg.allowLive && <Alert tone="info">{t("billing.testMode")}</Alert>}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title={t("billing.current")} />
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-semibold text-fg">{ent?.planName ?? "–"}</span>
              <Badge tone={statusTone[status] ?? "neutral"}>{t(`billing.statuses.${status}` as MessageKey)}</Badge>
            </div>
            {status === "trialing" && ent?.trialEnd && <p className="text-sm text-fg-2">{t("billing.trialEnds", { date: formatDate(ent.trialEnd, locale) })}</p>}
            {status !== "trialing" && ent?.currentPeriodEnd && (
              <p className="text-sm text-fg-2">{t(ent.cancelAtPeriodEnd ? "billing.endsOn" : "billing.renewsOn", { date: formatDate(ent.currentPeriodEnd, locale) })}</p>
            )}
            <p className="text-sm text-fg-2">{t("billing.portalHint")}</p>
            <PortalButton disabled={!cfg.configured || !ent?.hasStripe} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("billing.usage")} />
          <CardBody className="space-y-4">
            {ent ? (
              <>
                <Meter label={t("billing.clients")} used={ent.usage.activeClients} max={ent.maxActiveClients} unlimited={ent.unlimitedClients} format={(n) => formatNumber(n, locale)} hint={t("billing.clientsHint")} />
                <Meter label={t("billing.staff")} used={ent.usage.staff} max={ent.maxStaff} unlimited={ent.unlimitedStaff} format={(n) => formatNumber(n, locale)} />
                <Meter label={t("billing.storage")} used={Math.round(ent.usage.storageBytes / 1048576)} max={ent.storageMb} unlimited={ent.unlimitedStorage} format={mb} />
              </>
            ) : <p className="text-sm text-fg-2">–</p>}
          </CardBody>
        </Card>
      </div>

      <section aria-labelledby="plans-h" className="space-y-3">
        <h2 id="plans-h" className="text-lg font-semibold text-fg">{t("billing.plans")}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => {
            const isCurrent = ent?.plan === p.key && status !== "trialing";
            const prices = (["month", "year"] as const).map((iv) => ({ iv, price: p.plan_prices.find((x) => x.interval === iv && x.is_active) }));
            return (
              <Card key={p.id} className={isCurrent ? "border-gold/60" : undefined}>
                <CardBody className="flex h-full flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-fg">{p.name}</h3>
                    {isCurrent && <Badge tone="gold">{t("billing.currentPlan")}</Badge>}
                  </div>
                  {p.description && <p className="text-sm text-fg-2">{p.description}</p>}
                  <ul className="space-y-1 text-sm text-fg-2">
                    <li>{t("billing.clients")}: {p.max_active_clients == null ? t("billing.unlimited") : formatNumber(p.max_active_clients, locale)}</li>
                    <li>{t("billing.staff")}: {p.max_staff == null ? t("billing.unlimited") : formatNumber(p.max_staff, locale)}</li>
                    <li>{t("billing.storage")}: {p.storage_mb == null ? t("billing.unlimited") : mb(p.storage_mb)}</li>
                  </ul>
                  <ul className="space-y-1 text-sm">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2 text-fg"><Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t(`billing.features.${f}` as MessageKey)}</li>
                    ))}
                  </ul>
                  <div className="mt-auto space-y-3 border-t border-line pt-3">
                    {p.contact_sales ? <p className="text-sm text-fg-2">{t("billing.contactSales")}</p> : prices.map(({ iv, price }) => (
                      <div key={iv} className="space-y-1">
                        <p className="text-xs uppercase tracking-wide text-fg-2">{t(iv === "month" ? "billing.monthly" : "billing.yearly")}</p>
                        <p className="text-sm text-fg">
                          {price?.amount_cents != null ? t(iv === "month" ? "billing.perMonth" : "billing.perYear", { price: formatMoney(price.amount_cents, locale, price.currency) }) : t("billing.priceOpen")}
                        </p>
                        {price?.amount_cents != null && price.stripe_price_id && !hasLiveSubscription && (
                          <CheckoutButton plan={p.key} interval={iv} disabled={!cfg.configured} label={t("billing.choose")} />
                        )}
                      </div>
                    ))}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </section>

      <Card>
        <CardHeader title={t("billing.invoices")} />
        <CardBody>
          {invoices.length === 0 ? <p className="text-sm text-fg-2">{t("billing.noInvoices")}</p> : (
            <ul className="divide-y divide-line text-sm">
              {invoices.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-fg">{i.number ?? "–"} · {formatDate(i.created_at, locale)}</span>
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums text-fg">{formatMoney(i.amount_due, locale, i.currency.toUpperCase())}</span>
                    <Badge tone={i.status === "paid" ? "success" : i.status === "open" ? "warning" : "neutral"}>{t(`billing.invoiceStatus.${i.status}` as MessageKey)}</Badge>
                    {i.hosted_invoice_url && <a className="text-gold hover:underline" href={i.hosted_invoice_url} target="_blank" rel="noopener noreferrer">{t("billing.viewInvoice")}</a>}
                    {i.invoice_pdf && <a className="text-gold hover:underline" href={i.invoice_pdf} target="_blank" rel="noopener noreferrer">{t("billing.downloadPdf")}</a>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
