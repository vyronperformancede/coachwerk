import { Check, Minus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { FEATURES } from "@/server/billing";
import { pricesVisible } from "@/server/plan-prices";
import { yearlySavingMonths } from "@/lib/plan-pricing";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { PageIntro } from "@/components/marketing/sections";
import { siteMetadata } from "@/lib/site-meta";
import { getSiteVisitor } from "@/server/site-visitor";

export const generateMetadata = () => siteMetadata("pricing", "/preise");

const STANDARD_TEXTS = new Set(["starter", "professional", "business", "enterprise"]);

export default async function PricingPage() {
  const [{ t, locale }, visitor] = await Promise.all([getT(), getSiteVisitor()]);
  const supabase = await createClient();
  // Nur öffentliche Tarife; Preise erscheinen erst, wenn sie im Super-Admin-Bereich freigegeben (eingetragen) sind
  const { data } = await supabase.from("subscription_plans")
    .select("id, key, name, sort, description, max_active_clients, max_staff, storage_mb, features, contact_sales, plan_prices(interval, amount_cents, is_active)")
    .eq("is_public", true).eq("audience", "coach").is("archived_at", null).order("sort");
  const plans = data ?? [];
  const visible = await pricesVisible();
  const active = (p: (typeof plans)[number], iv: "month" | "year") =>
    visible ? p.plan_prices.find((x) => x.interval === iv && x.is_active && x.amount_cents != null) : undefined;
  const anyPrice = plans.some((p) => !!active(p, "month") || !!active(p, "year"));
  // Enterprise und andere Tarife „auf Anfrage“: Kontingente werden individuell vereinbart
  const limit = (p: (typeof plans)[number], v: number | null) => (p.contact_sales || v == null ? t("site.pricing.unlimited") : formatNumber(v, locale));
  const storage = (p: (typeof plans)[number]) => (p.contact_sales || p.storage_mb == null ? t("site.pricing.unlimited") : `${formatNumber(p.storage_mb / 1024, locale, 1)} GB`);
  const text = (p: (typeof plans)[number]) => (STANDARD_TEXTS.has(p.key) ? t(`site.pricing.plans.${p.key}` as MessageKey) : p.description);
  const featureKeys = FEATURES.filter((f) => f !== "core");
  // Angemeldete Coaches: laufender Tarif wird markiert, höhere Tarife bieten ein Upgrade an
  const mine = visitor.plan;
  const running = mine && ["active", "past_due"].includes(mine.status) ? mine : null;
  const currentSort = running ? plans.find((p) => p.key === running.key)?.sort ?? null : null;
  const ABO = "/app/einstellungen/abo#tarife";
  return (
    <>
      <PageIntro title={t("site.pricing.title")} intro={t("site.pricing.intro")} />
      <section className="mx-auto max-w-6xl space-y-8 px-4 pb-16">
        {!anyPrice && <Alert tone="info">{t("site.pricing.tbd")}</Alert>}
        {plans.length === 0 ? <p className="text-fg-2">{t("site.pricing.empty")}</p> : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {plans.map((p) => {
                const month = active(p, "month");
                const year = active(p, "year");
                const saving = yearlySavingMonths(month?.amount_cents, year?.amount_cents);
                const isMine = mine?.key === p.key && ["active", "past_due", "trialing"].includes(mine.status);
                const isActive = isMine && !!running;
                const isUpgrade = currentSort != null && p.sort > currentSort;
                return (
                  <div key={p.id} className={`flex flex-col rounded-[var(--radius-card)] border bg-surface p-5 ${isActive ? "border-gold/60" : "border-line"}`} data-plan={p.key} data-current={isMine ? mine!.status : undefined}>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-semibold">{p.name}</h2>
                      {isMine && <Badge tone="gold">{t(isActive ? "site.pricing.active" : "site.pricing.trial")}</Badge>}
                    </div>
                    {p.contact_sales ? (
                      <p className="mt-2 text-2xl font-semibold text-gold">{t("site.pricing.contactSales")}</p>
                    ) : month ? (
                      <div className="mt-2">
                        <p className="text-2xl font-semibold text-gold" data-price="month">
                          {formatMoney(month.amount_cents!, locale)} <span className="text-sm font-normal text-fg-3">{t("site.pricing.perMonth")}</span>
                        </p>
                        <p className="text-xs text-fg-3">{t("site.pricing.billedMonthly")}</p>
                      </div>
                    ) : (
                      <p className="mt-2 text-2xl font-semibold text-gold">{t("site.pricing.priceTbd")}</p>
                    )}
                    {!p.contact_sales && year && (
                      <div className="mt-3 rounded-lg border border-line bg-bg-2 p-3" data-price="year">
                        <p className="text-xs uppercase tracking-wide text-fg-3">{t("site.pricing.yearly")}</p>
                        <p className="mt-0.5 text-sm font-medium text-fg">{t("site.pricing.billedYearly", { price: formatMoney(year.amount_cents!, locale) })}</p>
                        {saving && <Badge tone="gold" className="mt-1.5">{t("site.pricing.yearlySaving", { count: saving })}</Badge>}
                      </div>
                    )}
                    {text(p) && <p className="mt-3 text-sm text-fg-2">{text(p)}</p>}
                    <ul className="mt-3 space-y-1 text-sm text-fg-2">
                      <li>{t("site.pricing.clients")}: <span className="text-fg">{limit(p, p.max_active_clients)}</span></li>
                      <li>{t("site.pricing.staff")}: <span className="text-fg">{limit(p, p.max_staff)}</span></li>
                      <li>{t("site.pricing.storage")}: <span className="text-fg">{storage(p)}</span></li>
                    </ul>
                    <div className="mt-auto pt-5">
                      {!visitor.member ? (
                        <ButtonLink href={p.contact_sales ? "/kontakt" : "/registrieren"} variant={p.contact_sales ? "secondary" : "primary"} className="w-full">
                          {p.contact_sales ? t("site.pricing.contact") : t("site.pricing.start")}
                        </ButtonLink>
                      ) : !mine || isActive ? null : p.contact_sales ? (
                        (!running || isUpgrade) && <ButtonLink href="/kontakt" variant="secondary" className="w-full">{t("site.pricing.contact")}</ButtonLink>
                      ) : running && !isUpgrade ? null : !mine.canManage ? (
                        <p className="text-xs text-fg-3">{t("site.pricing.manageHint")}</p>
                      ) : (
                        <ButtonLink href={ABO} className="w-full">
                          {t(running ? "site.pricing.upgrade" : "site.pricing.choosePlan")}
                        </ButtonLink>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="space-y-1 text-sm text-fg-2">
              {anyPrice && <p>{t("site.pricing.note")}</p>}
              <p>{t("site.pricing.seatsHint")}</p>
            </div>
            <div tabIndex={0} className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="p-4 text-left text-lg font-semibold">{t("site.pricing.compare")}</caption>
                <thead className="bg-bg-2 text-xs text-fg-3">
                  <tr><th scope="col" className="p-3 font-medium">{t("site.pricing.feature")}</th>{plans.map((p) => <th key={p.id} scope="col" className="p-3 text-center font-medium">{p.name}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.clients")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{limit(p, p.max_active_clients)}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.staff")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{limit(p, p.max_staff)}</td>)}</tr>
                  <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.storage")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{storage(p)}</td>)}</tr>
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
