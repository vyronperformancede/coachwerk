import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { requireClient } from "@/server/auth";
import { loadAppBranding } from "@/server/app-branding";
import { loadWeekRecap, recapToday } from "@/server/week-recap";
import { PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { displayUrl } from "@/lib/progress/share-card";
import {
  defaultSelection, isRunningWeek, MAX_WEEK_STATS, pickWeek, trendOf, volumeDisplay, weekEnd, weekOptions, WEEK_STATS, type WeekStat,
} from "@/lib/progress/week-recap";
import type { VideoStat } from "@/lib/progress/week-recap-video";
import { WeekVideoBuilder } from "./week-video-builder";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("weekRecap");

/** Wochen-Video: persönlicher Wochenrückblick als kurzes Video (Selbst-Tracker und betreute Kunden). */
export default async function WeekVideoPage({ searchParams }: PageProps<"/kunde/wochenvideo">) {
  const { clientId, membership } = await requireClient();
  const sp = await searchParams;
  const personal = membership.kind === "personal";
  const { today } = await recapToday(membership.organizationId);
  const monday = pickWeek(sp.woche, today);
  const { t, locale } = await getT();
  const [recap, branding] = await Promise.all([
    loadWeekRecap({ clientId, orgId: membership.organizationId, personal, monday }),
    personal ? Promise.resolve(null) : loadAppBranding(membership.organizationId),
  ]);
  const fmt = (n: number, d = 0) => formatNumber(n, locale, d);
  const day = new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "short", timeZone: "UTC" });
  const dayYear = new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const rangeOf = (m: string) => t("weekRecap.weekRange", { from: day.format(new Date(`${m}T12:00:00Z`)), to: dayYear.format(new Date(`${weekEnd(m)}T12:00:00Z`)) });
  const imperial = recap.unitSystem === "imperial";
  const u = (k: string) => t(`weekRecap.units.${k}` as MessageKey);

  const stats: VideoStat[] = [];
  for (const key of WEEK_STATS) {
    const raw = recap.values[key];
    if (raw === null) continue;
    let value = raw;
    let digits = 0;
    let unit: string | null = null;
    if (key === "volume_kg") {
      const v = volumeDisplay(raw, recap.unitSystem);
      value = v.value; digits = v.digits; unit = u(v.unit);
    } else if (key === "activity_km") {
      value = imperial ? Math.round(raw * 0.621371 * 10) / 10 : raw;
      digits = Number.isInteger(value) ? 0 : 1; unit = u(imperial ? "mi" : "km");
    } else if (key === "minutes") {
      unit = u("min");
    } else if (key === "weight") {
      digits = 1; unit = u(imperial ? "lb" : "kg");
    }
    let sub: string | null = null;
    let up: boolean | null = null;
    if (key === "records" && recap.best) {
      sub = t("weekRecap.trend.best", { name: recap.best.name, weight: `${fmt(recap.best.weight, Number.isInteger(recap.best.weight) ? 0 : 1)} ${u(imperial ? "lb" : "kg")}` });
    } else {
      const tr = trendOf(key, raw, recap.previous[key]);
      if (tr.trend === "same") sub = t("weekRecap.trend.same");
      else if (tr.trend) {
        // Differenz in derselben Einheit wie der angezeigte Wert
        const scaled = key === "volume_kg" ? volumeDisplay(Math.abs(tr.diff), recap.unitSystem) : null;
        const diffText = scaled ? `${fmt(scaled.value, scaled.digits)} ${u(scaled.unit)}`
          : `${fmt(Math.abs(key === "activity_km" && imperial ? tr.diff * 0.621371 : tr.diff), key === "activity_km" ? 1 : 0)}${unit ? ` ${unit}` : ""}`;
        sub = t(tr.trend === "up" ? "weekRecap.trend.up" : "weekRecap.trend.down", { diff: diffText });
        up = tr.trend === "up";
      }
    }
    stats.push({ key, value, digits, signed: key === "weight", unit, label: t(`weekRecap.stats.${key}` as MessageKey), sub, up });
  }

  const running = isRunningWeek(monday, today);
  const options = weekOptions(today).map((m, i) => ({ value: m, label: i === 0 ? t("weekRecap.weekCurrent") : i === 1 ? `${t("weekRecap.weekLast")} · ${rangeOf(m)}` : rangeOf(m) }));
  const white = Boolean(branding);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("weekRecap.title")} description={t("weekRecap.subtitle")}
        actions={<ButtonLink href="/kunde/fortschritt" variant="secondary">{t("common.back")}</ButtonLink>} />
      <WeekVideoBuilder key={monday} week={monday} weeks={options} stats={stats} initial={defaultSelection(recap.values) as WeekStat[]} max={MAX_WEEK_STATS}
        firstName={recap.firstName}
        texts={{
          kicker: t("weekRecap.video.kicker"),
          title: t("weekRecap.video.title"),
          titleName: recap.firstName ? t("weekRecap.video.titleName", { name: recap.firstName }) : null,
          range: rangeOf(monday),
          outroTitle: t("weekRecap.video.outroTitle"),
          outroText: running ? t("weekRecap.video.outroRunning") : t("weekRecap.video.outroText"),
        }}
        brandInfo={{
          logo: branding?.logoUrl ?? "/branding/header-700.webp",
          accent: branding?.accent ?? brand.gold,
          name: branding?.appName ?? brand.productName,
          link: white ? null : displayUrl(recap.link),
          linkHint: personal && recap.link.includes("/e/") ? t("progress.share.linkHintReferral") : t("progress.share.linkHintSite", { product: brand.productName }),
        }} />
    </div>
  );
}
