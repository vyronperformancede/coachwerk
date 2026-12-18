import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Lock } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { CONSUMER_FEATURES, advertisedFeatures, cycleModuleEnabled, loadConsumerPlans, loadPersonalEntitlements } from "@/server/billing";
import { visibleFeatures } from "@/lib/plan-features";
import { pricesVisible } from "@/server/plan-prices";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { CurrentPlanMarker } from "@/components/billing/current-plan-marker";
import { ConsumerCheckout, ConsumerPortalButton } from "@/components/billing/consumer-billing";
import { isNativeAppRequest } from "@/server/native-app";
import { PromoCodeBox } from "@/components/billing/promo-code";
import { activePromo } from "@/server/promo";
import { describePromo } from "@/lib/promo";
import { pageMetadata } from "@/lib/page-meta";
import { contactEmails } from "@/config/legal";

export const generateMetadata = () => pageMetadata("myPlan");

/** Abo des persönlichen Bereichs (Selbst-Tracker): Status, Nutzer-Tarife, Checkout, Kundenportal. */
export default async function PersonalPlanPage({ searchParams }: PageProps<"/kunde/abo">) {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const sp = await searchParams;
  const { t, locale } = await getT();
  const native = await isNativeAppRequest();
  const [ent, plans, visible, cycleOn] = await Promise.all([loadPersonalEntitlements(), loadConsumerPlans(), pricesVisible(), cycleModuleEnabled()]);
  const highlight = typeof sp.funktion === "string" ? sp.funktion : null;
  const money = (cents: number, currency: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
  const price = (p: (typeof plans)[number], iv: "month" | "year") => {
    const row = visible ? p.plan_prices.find((x) => x.interval === iv && x.is_active && x.amount_cents != null && x.stripe_price_id) : undefined;
    return row ? money(row.amount_cents!, row.currency) : null;
  };
  const running = ent && ["active", "past_due"].includes(ent.status) && ent.hasStripe;
  const currentSort = plans.find((p) => p.key === ent?.plan)?.sort ?? null;
  const promo = !running && visible ? await activePromo("self") : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("consumerBilling.title")} description={t("consumerBilling.subtitle")} />
      {native && <Alert tone="info">{t("nativeApp.billingUnavailable")}</Alert>}
      {sp.checkout === "erfolg" && <Alert tone="success">{t("consumerBilling.checkoutSuccess")}</Alert>}
      {highlight && (CONSUMER_FEATURES as readonly string[]).includes(highlight) && !ent?.features.includes(highlight) && (
        <Alert tone="info">{t("consumerBilling.featureLocked", { feature: t(`billing.features.${highlight}` as MessageKey) })}</Alert>
      )}

      <Card>
        <CardHeader title={t("consumerBilling.status")} />
        <CardBody className="space-y-2 text-sm" data-testid="personal-plan-status">
          {!ent || !ent.active ? (
            <p>{t("consumerBilling.inactive")}</p>
          ) : ent.status === "trialing" ? (
            <p>{t("consumerBilling.trial", { date: ent.trialEnd ? formatDate(ent.trialEnd, locale) : "–", plan: ent.planName ?? "" })}</p>
          ) : (
            <p>{t("consumerBilling.active", { plan: ent.planName ?? "" })}
              {ent.currentPeriodEnd && <> {t(ent.cancelAtPeriodEnd ? "consumerBilling.endsOn" : "consumerBilling.renewsOn", { date: formatDate(ent.currentPeriodEnd, locale) })}</>}
            </p>
          )}
          {!native && ent?.hasCustomer && <ConsumerPortalButton />}
          {!native && ent?.hasCustomer && (ent.status === "paused" || (ent.active && !ent.cancelAtPeriodEnd)) && (
            <Link href="/kunde/abo/kuendigen" className="block text-sm text-fg-3 underline hover:text-fg" data-testid="cancel-link">
              {ent.status === "paused" ? t("loyalty.cancel.managePause") : t("loyalty.cancel.link")}
            </Link>
          )}
        </CardBody>
      </Card>

      {!native && !running && visible && <PromoCodeBox kind="self" active={promo ? { code: promo.code, text: describePromo(promo, t, locale) } : null} />}

      {!native && <div className="grid gap-4 md:grid-cols-3" id="tarife">
        {plans.map((p) => {
          const current = ent?.active && ent.plan === p.key && ent.status !== "trialing";
          return (
            <Card key={p.id} className={current ? "border-gold ring-1 ring-gold/40" : undefined} data-plan={p.key}>
              <CardHeader title={p.name} description={current ? t("consumerBilling.current") : undefined} action={current ? <Badge tone="gold">{t("billing.activeBadge")}</Badge> : undefined} />
              <CardBody className="space-y-4 text-sm">
                <ul className="space-y-1.5">
                  {advertisedFeatures(visibleFeatures(CONSUMER_FEATURES, plans), cycleOn).map((f) => {
                    const has = p.features.includes(f);
                    return (
                      <li key={f} className={has ? "flex gap-2" : "flex gap-2 text-fg-3"}>
                        {has ? <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
                        <span>{t(`billing.features.${f}` as MessageKey)}<span className="sr-only"> – {t(has ? "consumerBilling.included" : "consumerBilling.notIncluded")}</span></span>
                      </li>
                    );
                  })}
                </ul>
                {current ? (
                  <div className="space-y-2">
                    <CurrentPlanMarker className="w-full justify-center" label={t("billing.currentMarker")} />
                    {ent?.interval && <p className="text-center text-xs text-fg-2">{t(ent.interval === "year" ? "consumerBilling.currentYearly" : "consumerBilling.currentMonthly")}</p>}
                    {ent?.hasCustomer && <ConsumerPortalButton label={t("billing.manage")} variant="ghost" full />}
                  </div>
                ) : running ? (
                  currentSort != null && <ConsumerPortalButton label={t(p.sort > currentSort ? "billing.upgrade" : "billing.downgrade")} variant={p.sort > currentSort ? "primary" : "secondary"} full />
                ) : <ConsumerCheckout plan={p.key} prices={{ month: price(p, "month"), year: price(p, "year") }} />}
              </CardBody>
            </Card>
          );
        })}
      </div>}
      {!native && running && <p className="text-sm text-fg-2">{t("consumerBilling.changeViaPortal")}</p>}
      <p className="text-xs text-fg-3">{t("consumerBilling.dataNote")}</p>
      <p className="text-xs text-fg-3">{t("billing.billingQuestions")} <a href={`mailto:${contactEmails.billing}`} className="text-gold hover:underline">{contactEmails.billing}</a></p>
    </div>
  );
}
