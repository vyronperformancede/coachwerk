import Link from "next/link";
import { Check } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requirePermission } from "@/server/auth";
import { FEATURES, advertisedFeatures, cycleModuleEnabled, loadBillingInvoices, loadEntitlements, loadPlans } from "@/server/billing";
import { stripeConfig } from "@/lib/stripe";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader, type BadgeTone } from "@/components/ui/feedback";
import { CheckoutButton, PortalButton, UpgradeButton } from "@/components/billing/billing-buttons";
import { createClient } from "@/lib/supabase/server";
import { ButtonLink } from "@/components/ui/button";
import { pricesVisible, verifyStripePrice } from "@/server/plan-prices";
import { yearlySavingMonths } from "@/lib/plan-pricing";
import { requiredPlanFor } from "@/lib/plan-features";
import { activePromo } from "@/server/promo";
import { describePromo } from "@/lib/promo";
import { PromoCodeBox } from "@/components/billing/promo-code";
import { CurrentPlanMarker } from "@/components/billing/current-plan-marker";
import { pageMetadata } from "@/lib/page-meta";
import { contactEmails } from "@/config/legal";
import { isNativeAppRequest } from "@/server/native-app";

export const generateMetadata = () => pageMetadata("subscription");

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
  const native = await isNativeAppRequest();
  const [ent, plans, invoices, cycleOn] = await Promise.all([loadEntitlements(membership.organizationId), loadPlans(), loadBillingInvoices(membership.organizationId), cycleModuleEnabled()]);
  const cfg = stripeConfig();
  const status = ent?.status ?? "none";
  const feature = typeof sp.funktion === "string" && (FEATURES as readonly string[]).includes(sp.funktion) ? sp.funktion : null;
  const mb = (n: number) => `${formatNumber(n, locale)} MB`;
  const supabase = await createClient();
  const org = membership.organizationId;
  // Wirksame Preise (Bestandskunden-/Einführungspreis oder Standard) je Tarif und Intervall
  // Nur Preise, deren Stripe-Preis exakt zu Betrag, Währung und Intervall passt, sind buchbar (gleiche Prüfung wie im Checkout)
  const effective = new Map<string, { amount: number; currency: string; variant: string; label: string | null; endsAt: string | null; bookable: boolean }>();
  const visible = await pricesVisible();
  const [{ data: myAddons }] = await Promise.all([
    supabase.from("organization_addons").select("id, quantity, ends_at, addon:plan_addons(name, description)").eq("organization_id", org).order("created_at"),
    ...plans.filter((p) => !p.contact_sales).flatMap((p) => (["month", "year"] as const).map(async (iv) => {
      const { data } = await supabase.rpc("checkout_price", { p_org: org, p_plan: p.key, p_interval: iv });
      const r = data?.[0];
      if (!visible || r?.amount_cents == null || !r.stripe_price_id) return;
      const check = cfg.configured ? await verifyStripePrice(r.stripe_price_id, { amountCents: r.amount_cents, currency: r.currency, interval: iv }) : { ok: false };
      effective.set(`${p.key}:${iv}`, { amount: r.amount_cents, currency: r.currency, variant: r.variant, label: r.label, endsAt: r.ends_at, bookable: check.ok });
    })),
  ]);
  const hasLiveSubscription = !!ent?.hasStripe && !ent?.manualGrant && !["canceled", "incomplete_expired", "expired"].includes(status);
  const currentSort = plans.find((p) => p.key === ent?.plan)?.sort ?? null;
  // Vom Plattform-Team freigeschaltet: keine Buchung anderer Tarife anbieten (würde ein bezahltes Abo zusätzlich starten)
  const granted = !hasLiveSubscription && !!ent?.manualGrant && ["active", "past_due"].includes(status);
  const promo = !hasLiveSubscription && !granted && visible ? await activePromo("coach") : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("billing.title")} description={t("billing.subtitle")} />
      {native && <Alert tone="info">{t("nativeApp.billingUnavailable")}</Alert>}
      {sp.checkout === "erfolg" && <Alert tone="success">{t("billing.checkoutSuccess")}</Alert>}
      {sp.checkout === "abgebrochen" && <Alert tone="info">{t("billing.checkoutCancelled")}</Alert>}
      {sp.upgrade === "erfolg" && <Alert tone="success">{t("billing.checkoutSuccess")}</Alert>}
      {feature && (() => {
        const needed = requiredPlanFor(feature, plans);
        return (
          <Alert tone="warning" title={t("billing.featureLocked")}>
            {t(`billing.features.${feature}` as MessageKey)}{needed ? ` · ${t("upgradeHint.availableFrom", { plan: needed.name })}` : ""}
          </Alert>
        );
      })()}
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
            {ent?.manualGrant && status === "active" && (
              <p className="text-sm text-fg-2">{ent.manualUntil ? t("billing.manualGrantUntil", { date: formatDate(new Date(new Date(ent.manualUntil).getTime() - 1000).toISOString(), locale) }) : t("billing.manualGrant")}</p>
            )}
            {status !== "trialing" && !ent?.manualGrant && ent?.currentPeriodEnd && (
              <p className="text-sm text-fg-2">{t(ent.cancelAtPeriodEnd ? "billing.endsOn" : "billing.renewsOn", { date: formatDate(ent.currentPeriodEnd, locale) })}</p>
            )}
            {!native && <p className="text-sm text-fg-2">{t("billing.portalHint")}</p>}
            {!native && <PortalButton disabled={!cfg.configured || !ent?.hasStripe} />}
            {!native && hasLiveSubscription && (!ent?.cancelAtPeriodEnd || status === "paused") && (
              <Link href="/app/einstellungen/abo/kuendigen" className="block text-sm text-fg-3 underline hover:text-fg" data-testid="cancel-link">
                {status === "paused" ? t("loyalty.cancel.managePause") : t("loyalty.cancel.link")}
              </Link>
            )}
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
                <Meter label={t("planExtras.fields.videoStorage")} used={Math.round((ent.usage.videoStorageBytes ?? 0) / 1048576)} max={ent.videoStorageMb} unlimited={ent.unlimitedVideoStorage} format={mb} hint={t("planExtras.videoHint")} />
                {ent.features.includes("integrations") && (
                  <Meter label={t("planExtras.apiToday")} used={ent.usage.apiRequestsToday ?? 0} max={ent.apiRequestsDay} unlimited={ent.unlimitedApiRequests} format={(n) => formatNumber(n, locale)} />
                )}
              </>
            ) : <p className="text-sm text-fg-2">–</p>}
          </CardBody>
        </Card>
      </div>

      {(myAddons ?? []).length > 0 && (
        <Card>
          <CardHeader title={t("planExtras.myAddons")} />
          <CardBody>
            <ul className="space-y-2 text-sm">
              {(myAddons ?? []).map((a) => (
                <li key={a.id}>
                  <span className="font-medium text-fg">{a.quantity} × {a.addon?.name}</span>
                  {a.ends_at && <span className="text-fg-2"> · {t("planExtras.until", { date: formatDate(a.ends_at, locale) })}</span>}
                  {a.addon?.description && <p className="text-fg-2">{a.addon.description}</p>}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {!native && <section id="tarife" aria-labelledby="plans-h" className="scroll-mt-20 space-y-3">
        <h2 id="plans-h" className="text-lg font-semibold text-fg">{t("billing.plans")}</h2>
        {hasLiveSubscription && <p className="text-sm text-fg-2">{t("billing.upgradeHint")}</p>}
        {!hasLiveSubscription && !granted && visible && cfg.configured && <PromoCodeBox kind="coach" active={promo ? { code: promo.code, text: describePromo(promo, t, locale) } : null} />}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => {
            const isCurrent = ent?.plan === p.key && status !== "trialing";
            const isUpgrade = hasLiveSubscription && currentSort != null && p.sort > currentSort;
            const isDowngrade = hasLiveSubscription && currentSort != null && p.sort < currentSort && !p.contact_sales;
            // Gebuchter Tarif (bezahlt oder vom Plattform-Team freigeschaltet): kein „Tarif wählen“ mehr
            const owned = isCurrent && ["active", "past_due"].includes(status);
            const ownedInterval = owned && hasLiveSubscription ? ent?.interval ?? null : null;
            const prices = (["month", "year"] as const).map((iv) => ({ iv, price: visible ? p.plan_prices.find((x) => x.interval === iv && x.is_active) : undefined }));
            const quota = (v: number | null, fmt: (n: number) => string) => (p.contact_sales ? t("billing.individual") : v == null ? t("billing.unlimited") : fmt(v));
            const n = (v: number) => formatNumber(v, locale);
            const saving = yearlySavingMonths(effective.get(`${p.key}:month`)?.amount ?? prices[0].price?.amount_cents, effective.get(`${p.key}:year`)?.amount ?? prices[1].price?.amount_cents);
            return (
              <Card key={p.id} className={owned ? "border-gold ring-1 ring-gold/40" : isCurrent ? "border-gold/60" : undefined} data-plan={p.key}>
                <CardBody className="flex h-full flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-fg">{p.name}</h3>
                    {isCurrent && <Badge tone="gold">{t(["active", "past_due"].includes(status) ? "billing.activeBadge" : "billing.currentPlan")}</Badge>}
                  </div>
                  {p.description && <p className="text-sm text-fg-2">{p.description}</p>}
                  <ul className="space-y-1 text-sm text-fg-2">
                    <li>{t("billing.clients")}: {quota(p.max_active_clients, n)}</li>
                    <li>{t("billing.staff")}: {quota(p.max_staff, n)}</li>
                    <li>{t("billing.storage")}: {quota(p.storage_mb, mb)}</li>
                    <li>{t("planExtras.fields.videoStorage")}: {quota(p.video_storage_mb, mb)}</li>
                    {p.features.includes("integrations") && (
                      <li>{t("planExtras.fields.apiRequests")}: {p.api_requests_day == null ? t("billing.unlimited") : formatNumber(p.api_requests_day, locale)}</li>
                    )}
                  </ul>
                  <ul className="space-y-1 text-sm">
                    {advertisedFeatures(p.features, cycleOn).map((f) => (
                      <li key={f} className="flex gap-2 text-fg"><Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t(`billing.features.${f}` as MessageKey)}</li>
                    ))}
                  </ul>
                  <div className="mt-auto space-y-3 border-t border-line pt-3">
                    {p.contact_sales ? (
                      <>
                        <p className="text-sm text-fg-2">{t("billing.contactSales")}</p>
                        <ButtonLink href="/kontakt" variant="secondary" size="sm">{t("billing.requestOffer")}</ButtonLink>
                      </>
                    ) : prices.map(({ iv, price }) => {
                      const eff = effective.get(`${p.key}:${iv}`);
                      const shown = eff ? { amount: eff.amount, currency: eff.currency } : price?.amount_cents != null ? { amount: price.amount_cents, currency: price.currency } : null;
                      return (
                      <div key={iv} className="space-y-1" data-interval={iv}>
                        <p className="text-xs uppercase tracking-wide text-fg-2">{t(iv === "month" ? "billing.monthly" : "billing.yearly")}</p>
                        <p className="text-sm text-fg" data-amount={shown?.amount}>
                          {shown ? t(iv === "month" ? "billing.perMonth" : "billing.perYear", { price: formatMoney(shown.amount, locale, shown.currency) }) : t("billing.priceOpen")}
                        </p>
                        {shown && <p className="text-xs text-fg-3">{t(iv === "month" ? "billing.billedMonthly" : "billing.billedYearly")}</p>}
                        {shown && iv === "year" && saving && <Badge tone="gold">{t("billing.yearlySaving", { count: saving })}</Badge>}
                        {eff && eff.variant !== "standard" && (
                          <p className="text-xs text-gold">
                            {eff.label}{eff.endsAt ? ` · ${t("planExtras.until", { date: formatDate(eff.endsAt, locale) })}` : ""}
                          </p>
                        )}
                        {owned && ownedInterval === iv && <CurrentPlanMarker label={t("billing.currentMarker")} />}
                        {owned && ownedInterval && ownedInterval !== iv && eff?.bookable && (
                          <UpgradeButton plan={p.key} interval={iv} variant="secondary" label={t(iv === "year" ? "billing.switchToYearly" : "billing.switchToMonthly")} />
                        )}
                        {!owned && !granted && eff && !hasLiveSubscription && eff.bookable && (
                          <CheckoutButton plan={p.key} interval={iv} disabled={!cfg.configured} label={t("billing.choose")} />
                        )}
                        {eff && isUpgrade && eff.bookable && <UpgradeButton plan={p.key} interval={iv} label={t("billing.upgrade")} />}
                        {eff && !owned && !granted && (!hasLiveSubscription || isUpgrade) && !eff.bookable && cfg.configured && <p className="text-xs text-warning">{t("billing.priceBlocked")}</p>}
                      </div>
                      );
                    })}
                    {isDowngrade && <PortalButton size="sm" label={t("billing.downgrade")} disabled={!cfg.configured} testId={`downgrade-${p.key}`} />}
                    {owned && ent?.hasStripe && <PortalButton size="sm" variant="ghost" label={t("billing.manage")} disabled={!cfg.configured} testId="plan-card-portal" />}
                    {owned && !ownedInterval && <CurrentPlanMarker label={t("billing.currentMarker")} />}
                    {owned && ent?.manualGrant && <p className="text-xs text-fg-2">{t("billing.grantedHint")}</p>}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </section>}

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
                    {!native && i.hosted_invoice_url && <a className="text-gold hover:underline" href={i.hosted_invoice_url} target="_blank" rel="noopener noreferrer">{t("billing.viewInvoice")}</a>}
                    {i.invoice_pdf && <a className="text-gold hover:underline" href={i.invoice_pdf} target="_blank" rel="noopener noreferrer">{t("billing.downloadPdf")}</a>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-fg-3">{t("billing.billingQuestions")} <a href={`mailto:${contactEmails.billing}`} className="text-gold hover:underline">{contactEmails.billing}</a></p>
        </CardBody>
      </Card>
    </div>
  );
}
