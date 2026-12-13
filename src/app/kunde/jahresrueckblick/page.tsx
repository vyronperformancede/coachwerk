import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { requireClient } from "@/server/auth";
import { loadYearReview, reviewToday } from "@/server/year-review";
import { PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { YEAR_STATS, pickYear, yearDisplay, yearOptions } from "@/lib/progress/year-review";
import { YearReviewBuilder } from "./year-review-builder";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("yearReview");

/** Jahresrückblick als teilbare Karte (Selbst-Tracker und betreute Kunden). */
export default async function YearReviewPage({ searchParams }: PageProps<"/kunde/jahresrueckblick">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const today = await reviewToday(membership.organizationId);
  const year = pickYear(sp.jahr, today);
  const { years } = yearOptions(today);
  const { t, locale } = await getT();
  const personal = membership.kind === "personal";
  const review = await loadYearReview({ clientId, personal, year });
  const fmt = (n: number, d = 0) => formatNumber(n, locale, d);
  const options = YEAR_STATS.map((key) => {
    const v = review.values[key];
    if (!v) return { key, label: t(`loyalty.yearReview.stats.${key}` as MessageKey), value: null };
    const d = yearDisplay(key, v, review.unitSystem, fmt);
    const unit = d.unit === "sets" ? ` (${t("loyalty.yearReview.units.sets", { count: fmt(d.count) })})`
      : d.unit ? ` ${t(`loyalty.yearReview.units.${d.unit}` as MessageKey)}` : "";
    return { key, label: t(`loyalty.yearReview.stats.${key}` as MessageKey), value: `${d.big}${unit}` };
  });
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("loyalty.yearReview.title", { year })} description={t("loyalty.yearReview.subtitle", { product: brand.productName })}
        actions={<ButtonLink href="/kunde/fortschritt" variant="secondary">{t("common.back")}</ButtonLink>} />
      <YearReviewBuilder key={year} year={year} years={years} options={options} hasName={Boolean(review.firstName)}
        linkHint={personal && review.link.includes("/e/") ? t("progress.share.linkHintReferral") : t("progress.share.linkHintSite", { product: brand.productName })} />
    </div>
  );
}
