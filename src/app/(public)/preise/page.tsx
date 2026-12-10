import { Check, Minus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { FEATURES } from "@/server/billing";
import { Alert } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";

export const generateMetadata = () => siteMetadata("pricing", "/preise");

export default async function PricingPage() {
  const { t, locale } = await getT();
  const supabase = await createClient();
  // Nur öffentliche Tarife; Preise erscheinen erst, wenn sie im Super-Admin-Bereich freigegeben (eingetragen) sind
  const { data } = await supabase.from("subscription_plans")
    .select("id, key, name, description, max_active_clients, max_staff, storage_mb, features, contact_sales, plan_prices(interval, amount_cents, is_active)")
    .eq("is_public", true).is("archived_at", null).order("sort");
  const plans = data ?? [];
  const anyPrice = plans.some((p) => p.plan_prices.some((x) => x.is_active && x.amount_cents != null));
  const limit = (v: number | null, unit = "") => (v == null ? t("site.pricing.unlimited") : `${formatNumber(v, locale)}${unit}`);
  const featureKeys = FEATURES.filter((f) => f !== "core");
  return (
    <>
      <PageIntro title={t("site.pricing.title")} intro={t("site.pricing.intro")} />
      <section className="mx-auto max-w-6xl space-y-8 px-4 pb-16">
        {!anyPrice && <Alert tone="info">{t("site.pricing.tbd")}</Alert>}
        {plans.length === 0 ? <p className="text-fg-2">{t("site.pricing.empty")}</p> : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {plans.map((p) => {
                const month = p.plan_prices.find((x) => x.interval === "month" && x.is_active && x.amount_cents != null);
                return (
                  <div key={p.id} className="flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-5">
                    <h2 className="text-lg font-semibold">{p.name}</h2>
                    <p className="mt-2 text-2xl font-semibold text-gold">
                      {p.contact_sales ? t("site.pricing.contactSales") : month ? <>{formatMoney(month.amount_cents!, locale)} <span className="text-sm font-normal text-fg-3">{t("site.pricing.perMonth")}</span></> : t("site.pricing.priceTbd")}
                    </p>
                    {p.description && <p className="mt-2 text-sm text-fg-2">{p.description}</p>}
                    <p className="mt-3 text-sm text-fg-2">{t("site.pricing.clients")}: {limit(p.max_active_clients)}</p>
                    <div className="mt-auto pt-5">
                      <ButtonLink href={p.contact_sales ? "/kontakt" : "/registrieren"} variant={p.contact_sales ? "secondary" : "primary"} className="w-full">
                        {p.contact_sales ? t("site.pricing.contact") : t("site.pricing.start")}
                      </ButtonLink>
                    </div>
                  </div>
                );
              })}
            </div>
            <div tabIndex={0} className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="p-4 text-left text-lg font-semibold">{t("site.pricing.compare")}</caption>
                <thead className="bg-bg-2 text-xs text-fg-3">
                  <tr><th scope="col" className="p-3 font-medium">{t("site.pricing.feature")}</th>{plans.map((p) => <th key={p.id} scope="col" className="p-3 text-center font-medium">{p.name}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.clients")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{limit(p.max_active_clients)}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.staff")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{limit(p.max_staff)}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.storage")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{p.storage_mb == null ? t("site.pricing.unlimited") : `${formatNumber(p.storage_mb / 1024, locale, 1)} GB`}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("billing.features.core")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center"><Check className="mx-auto size-4 text-gold" aria-label={t("site.pricing.included")} /></td>)}</tr>
                  {featureKeys.map((f) => (
                    <tr key={f}>
                      <th scope="row" className="p-3 font-normal text-fg-2">{t(`billing.features.${f}` as MessageKey)}</th>
                      {plans.map((p) => (
                        <td key={p.id} className="p-3 text-center">
                          {p.features.includes(f)
                            ? <Check className="mx-auto size-4 text-gold" aria-label={t("site.pricing.included")} />
                            : <Minus className="mx-auto size-4 text-fg-3" aria-label={t("site.pricing.notIncluded")} />}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
