import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { requireClient } from "@/server/auth";
import { loadShareStats } from "@/server/share-card";
import { PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { SHARE_PERIODS, SHARE_STATS, formatSigned, type SharePeriod } from "@/lib/progress/share-card";
import { ShareCardBuilder } from "./share-card-builder";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("shareProgress");

/** Fortschrittskarte für Instagram & Co. erstellen (Selbst-Tracker und betreute Kunden). */
export default async function ShareProgressPage({ searchParams }: PageProps<"/kunde/fortschritt/teilen">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const period: SharePeriod = (SHARE_PERIODS as readonly string[]).includes(String(sp.zeitraum)) ? (String(sp.zeitraum) as SharePeriod) : "8";
  const { t, locale } = await getT();
  const personal = membership.kind === "personal";
  const stats = await loadShareStats({ clientId, orgId: membership.organizationId, personal, period });
  const options = SHARE_STATS.map((key) => {
    const v = stats.values[key];
    return {
      key,
      label: t(`progress.share.stats.${key}` as MessageKey),
      value: v === null ? null : key === "weight" ? formatSigned(v, stats.weightUnit, locale) : formatNumber(v, locale, 0),
    };
  });
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("progress.share.title")} description={t("progress.share.subtitle", { product: brand.productName })}
        actions={<ButtonLink href="/kunde/fortschritt" variant="secondary">{t("common.back")}</ButtonLink>} />
      <ShareCardBuilder key={period} period={period} options={options} hasName={Boolean(stats.firstName)}
        linkHint={personal && stats.link.includes("/e/") ? t("progress.share.linkHintReferral") : t("progress.share.linkHintSite", { product: brand.productName })} />
    </div>
  );
}
