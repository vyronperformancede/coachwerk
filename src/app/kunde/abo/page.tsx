import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Check, Lock } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { CONSUMER_FEATURES, loadConsumerPlans, loadPersonalEntitlements } from "@/server/billing";
import { pricesVisible } from "@/server/plan-prices";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ConsumerCheckout, ConsumerPortalButton } from "@/components/billing/consumer-billing";
import { PromoCodeBox } from "@/components/billing/promo-code";
import { activePromo } from "@/server/promo";
import { describePromo } from "@/lib/promo";

export const metadata: Metadata = { title: "Mein Abo" };

/** Abo des persönlichen Bereichs (Selbst-Tracker): Status, Nutzer-Tarife, Checkout, Kundenportal. */
export default async function PersonalPlanPage({ searchParams }: PageProps<"/kunde/abo">) {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const sp = await searchParams;
  const { t, locale } = await getT();
  const [ent, plans, visible] = await Promise.all([loadPersonalEntitlements(), loadConsumerPlans(), pricesVisible()]);
  const highlight = typeof sp.funktion === "string" ? sp.funktion : null;
  const money = (cents: number, currency: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
  const price = (p: (typeof plans)[number], iv: "month" | "year") => {
    const row = visible ? p.plan_prices.find((x) => x.interval === iv && x.is_active && x.amount_cents != null && x.stripe_price_id) : undefined;
    return row ? money(row.amount_cents!, row.currency) : null;
  };
  const running = ent && ["active", "past_due"].includes(ent.status) && ent.hasStripe;
  const promo = !running && visible ? await activePromo("self") : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("consumerBilling.title")} description={t("consumerBilling.subtitle")} />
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
          {ent?.hasCustomer && <ConsumerPortalButton />}
        </CardBody>
      </Card>

      {!running && visible && <PromoCodeBox kind="self" active={promo ? { code: promo.code, text: describePromo(promo, t, locale) } : null} />}

      <div className="grid gap-4 md:grid-cols-3" id="tarife">
        {plans.map((p) => {
          const current = ent?.active && ent.plan === p.key && ent.status !== "trialing";
          return (
            <Card key={p.id} className={current ? "border-gold" : undefined}>
              <CardHeader title={p.name} description={current ? t("consumerBilling.current") : undefined} />
              <CardBody className="space-y-4 text-sm">
                <ul className="space-y-1.5">
                  {CONSUMER_FEATURES.map((f) => {
                    const has = p.features.includes(f);
                    return (
                      <li key={f} className={has ? "flex gap-2" : "flex gap-2 text-fg-3"}>
                        {has ? <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
                        <span>{t(`billing.features.${f}` as MessageKey)}<span className="sr-only"> – {t(has ? "consumerBilling.included" : "consumerBilling.notIncluded")}</span></span>
                      </li>
                    );
                  })}
                </ul>
                {current || running ? null : <ConsumerCheckout plan={p.key} prices={{ month: price(p, "month"), year: price(p, "year") }} />}
              </CardBody>
            </Card>
          );
        })}
      </div>
      {running && <p className="text-sm text-fg-2">{t("consumerBilling.changeViaPortal")}</p>}
      <p className="text-xs text-fg-3">{t("consumerBilling.dataNote")}</p>
    </div>
  );
}
