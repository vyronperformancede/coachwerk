import Link from "next/link";
import { loadMarketplaceOpen } from "@/server/marketplace";
import { Check, Lock, Minus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { CONSUMER_FEATURES, FEATURES, advertisedFeatures, cycleModuleEnabled, loadConsumerPlans } from "@/server/billing";
import { visibleFeatures } from "@/lib/plan-features";
import { pricesVisible } from "@/server/plan-prices";
import { yearlySavingMonths } from "@/lib/plan-pricing";
import { Alert, Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { JsonLd, PageIntro } from "@/components/marketing/sections";
import { IntervalSwitch } from "@/components/marketing/interval-switch";
import { cn } from "@/components/ui/cn";
import { siteMetadata } from "@/lib/site-meta";
import { getSiteVisitor, type SiteVisitor } from "@/server/site-visitor";
import type { Locale } from "@/i18n/config";

type T = Awaited<ReturnType<typeof getT>>["t"];

export const generateMetadata = () => siteMetadata("pricing", "/preise");

const STANDARD_TEXTS = new Set(["starter", "professional", "business", "enterprise"]);

const CONSUMER_TEXTS = new Set(["consumer_basic", "consumer_plus", "consumer_premium"]);
const CONSUMER_FAQ_KEYS = ["trial", "cancel", "coach", "account", "tax"] as const;

/**
 * Öffentliche Preisseite mit zwei Wegen: Coach-Tarife und Nutzer-Abos (Selbst-Tracker). Der Weg ist per
 * `?fuer=selbst` bzw. `?fuer=coach` verlinkbar; Selbst-Tracker sehen ihn nur, solange die Registrierung freigeschaltet ist.
 */
export default async function PricingPage({ searchParams }: PageProps<"/preise">) {
  const [{ t, locale }, visitor, supabase, sp] = await Promise.all([getT(), getSiteVisitor(), createClient(), searchParams]);
  const selfTracking = (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  const fuer = typeof sp.fuer === "string" ? sp.fuer : null;
  const path: "coach" | "selbst" = selfTracking && (fuer === "selbst" || (fuer !== "coach" && visitor.personal)) ? "selbst" : "coach";
  return (
    <>
      <PageIntro title={t("site.pricing.heading")} intro={t(selfTracking ? "site.pricing.introPaths" : "site.pricing.intro")}>
        {selfTracking && (
          <nav aria-label={t("site.pricing.paths.label")} className="mt-8 inline-flex rounded-full border border-line bg-surface p-1" data-testid="pricing-paths">
            {(["coach", "selbst"] as const).map((k) => (
              <Link key={k} href={`/preise?fuer=${k}`} scroll={false} aria-current={path === k ? "page" : undefined}
                className={cn("rounded-full px-4 py-2 text-sm font-medium transition-colors sm:px-6",
                  path === k ? "bg-gold text-on-gold" : "text-fg-2 hover:text-fg")}>
                {t(`site.pricing.paths.${k}`)}
              </Link>
            ))}
          </nav>
        )}
      </PageIntro>
      {path === "selbst" ? <ConsumerPlans t={t} locale={locale} visitor={visitor} /> : <CoachPlans t={t} locale={locale} visitor={visitor} />}
    </>
  );
}

async function CoachPlans({ t, locale, visitor }: { t: T; locale: Locale; visitor: SiteVisitor }) {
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
  // KI-Assistent erst zeigen, wenn ein öffentlicher Tarif ihn enthält (bis zur Freigabe kein Werbeversprechen)
  const featureKeys = advertisedFeatures(visibleFeatures(FEATURES.filter((f) => f !== "core"), plans), await cycleModuleEnabled());
  // Angemeldete Coaches: laufender Tarif wird markiert, höhere Tarife bieten ein Upgrade an
  const mine = visitor.plan;
  const running = mine && ["active", "past_due"].includes(mine.status) ? mine : null;
  const currentSort = running ? plans.find((p) => p.key === running.key)?.sort ?? null : null;
  const ABO = "/app/einstellungen/abo#tarife";
  return (
      <section className="mx-auto max-w-6xl space-y-8 px-4 pb-16" data-testid="pricing-coach">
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
              {anyPrice && <p>{t("site.pricing.tax")}</p>}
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
  );
}

/** Nutzer-Abos (Selbst-Tracker): Monat/Jahr-Umschalter, drei Tarife, Vergleich und Fragen. Preise nur aus der Datenbank. */
async function ConsumerPlans({ t, locale, visitor }: { t: T; locale: Locale; visitor: SiteVisitor }) {
  const [plans, visible, finderOpen, cycleOn] = await Promise.all([loadConsumerPlans(), pricesVisible(), loadMarketplaceOpen(), cycleModuleEnabled()]);
  const price = (p: (typeof plans)[number], iv: "month" | "year") =>
    visible ? p.plan_prices.find((x) => x.interval === iv && x.is_active && x.amount_cents != null && x.stripe_price_id) : undefined;
  const money = (row: { amount_cents: number | null; currency: string }) => formatMoney(row.amount_cents!, locale, row.currency);
  const anyPrice = plans.some((p) => !!price(p, "month") || !!price(p, "year"));
  // Größte Jahresersparnis für den Hinweis am Umschalter (z. B. „2 Monate gratis“)
  const savings = plans.map((p) => yearlySavingMonths(price(p, "month")?.amount_cents, price(p, "year")?.amount_cents) ?? 0);
  const maxSaving = Math.max(0, ...savings);
  const highlight = (p: (typeof plans)[number]) => p.features.includes("coach_finder");
  const storage = (mb: number | null) => (mb == null ? "–" : mb >= 1024 ? `${formatNumber(mb / 1024, locale, 1)} GB` : `${formatNumber(mb, locale)} MB`);
  const cta = visitor.personal
    ? { href: "/kunde/abo#tarife", label: t("site.pricing.self.choose") }
    : !visitor.member ? { href: "/registrieren?art=selbst", label: t("site.pricing.self.start") } : null;
  const faq = CONSUMER_FAQ_KEYS.map((k) => ({ q: t(`site.pricing.self.faq.${k}.q` as MessageKey), a: t(`site.pricing.self.faq.${k}.a` as MessageKey) }));

  const priceBlock = (p: (typeof plans)[number], iv: "month" | "year") => {
    const row = price(p, iv);
    const saving = iv === "year" ? yearlySavingMonths(price(p, "month")?.amount_cents, row?.amount_cents) : null;
    return (
      <div className={iv === "month" ? "group-data-[interval=year]:hidden" : "hidden group-data-[interval=year]:block"} data-price={iv}>
        {row ? (
          <>
            <p className="text-3xl font-semibold text-gold">
              {money(row)} <span className="text-sm font-normal text-fg-3">{t(iv === "month" ? "site.pricing.perMonth" : "site.pricing.perYear")}</span>
            </p>
            <p className="mt-1 text-xs text-fg-3">
              {iv === "month" ? t("site.pricing.self.monthly") : t("site.pricing.self.yearly", { price: formatMoney(Math.round(row.amount_cents! / 12), locale, row.currency) })}
            </p>
            {saving && <Badge tone="gold" className="mt-2">{t("site.pricing.yearlySaving", { count: saving })}</Badge>}
          </>
        ) : <p className="text-2xl font-semibold text-gold">{t("site.pricing.priceTbd")}</p>}
      </div>
    );
  };

  return (
    <section className="mx-auto max-w-6xl space-y-10 px-4 pb-16" data-testid="pricing-self">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) }} />
      {!anyPrice && <Alert tone="info">{t("site.pricing.tbd")}</Alert>}
      {plans.length === 0 ? <p className="text-fg-2">{t("site.pricing.empty")}</p> : (
        <IntervalSwitch labels={{
          group: t("site.pricing.self.interval"), month: t("site.pricing.self.month"), year: t("site.pricing.self.year"),
          yearHint: maxSaving > 0 ? t("site.pricing.self.yearHint", { count: maxSaving }) : undefined,
        }}>
          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} data-plan={p.key}
                className={cn("relative flex flex-col rounded-[var(--radius-card)] border bg-surface p-6", highlight(p) ? "border-gold/70 ring-1 ring-gold/30" : "border-line")}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{p.name}</h2>
                  {highlight(p) && <Badge tone="gold">{t(finderOpen ? "site.pricing.self.coachBadge" : "site.pricing.self.coachBadgeSoon")}</Badge>}
                </div>
                <div className="mt-3 min-h-[5.5rem]">
                  {priceBlock(p, "month")}
                  {priceBlock(p, "year")}
                </div>
                <p className="mt-3 text-sm text-fg-2">{CONSUMER_TEXTS.has(p.key) ? t(`site.pricing.self.plans.${p.key}${p.key === "consumer_premium" && !finderOpen ? "_soon" : ""}` as MessageKey) : p.description}</p>
                <ul className="mt-4 space-y-2 text-sm">
                  {advertisedFeatures(visibleFeatures(CONSUMER_FEATURES, plans), cycleOn).map((f) => {
                    const has = p.features.includes(f);
                    return (
                      <li key={f} className={has ? "flex gap-2" : "flex gap-2 text-fg-3"}>
                        {has ? <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
                        <span>{t(`billing.features.${f}` as MessageKey)}{f === "coach_finder" && has && !finderOpen && <> ({t("marketing.featuresFrom.soon")})</>}<span className="sr-only"> – {t(has ? "site.pricing.included" : "site.pricing.notIncluded")}</span></span>
                      </li>
                    );
                  })}
                </ul>
                {cta && (
                  <div className="mt-auto pt-6">
                    <ButtonLink href={cta.href} variant={highlight(p) ? "primary" : "secondary"} className="w-full">{cta.label}</ButtonLink>
                  </div>
                )}
              </div>
            ))}
          </div>
        </IntervalSwitch>
      )}
      <div className="space-y-1 text-sm text-fg-2">
        <p>{t("site.pricing.self.trialNote")}</p>
        {anyPrice && <p>{t("site.pricing.self.note")}</p>}
        {anyPrice && <p>{t("site.pricing.tax")}</p>}
        {visitor.member && !visitor.personal && <p>{t("site.pricing.self.memberHint")}</p>}
      </div>

      {plans.length > 0 && (
        <div tabIndex={0} className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
          <table className="w-full min-w-[520px] text-left text-sm">
            <caption className="p-4 text-left text-lg font-semibold">{t("site.pricing.compare")}</caption>
            <thead className="bg-bg-2 text-xs text-fg-3">
              <tr><th scope="col" className="p-3 font-medium">{t("site.pricing.feature")}</th>{plans.map((p) => <th key={p.id} scope="col" className="p-3 text-center font-medium">{p.name}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {advertisedFeatures(visibleFeatures(CONSUMER_FEATURES, plans), cycleOn).map((f) => (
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
              <tr><th scope="row" className="p-3 font-normal text-fg-2">{t("site.pricing.self.storage")}</th>{plans.map((p) => <td key={p.id} className="p-3 text-center">{storage(p.storage_mb)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">{t("site.pricing.self.faqTitle")}</h2>
        {faq.map((i) => (
          <details key={i.q} className="rounded-[var(--radius-card)] border border-line bg-surface p-4 open:border-gold/40">
            <summary className="cursor-pointer list-none font-medium text-fg marker:hidden">{i.q}</summary>
            <p className="mt-2 text-sm text-fg-2">{i.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
