import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { loadAchievements, markAchievementsSeen } from "@/server/achievements";
import { loadOrgTz } from "@/server/calendar";
import { METRIC_AREA, newBadges } from "@/lib/achievements";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { BadgeIcon, badgeName, metricValue } from "@/components/achievements/badge";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("achievements");

/** Erfolge und Abzeichen der angemeldeten Person (Kunden und Selbst-Tracker). */
export default async function AchievementsPage() {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const [data, tz] = await Promise.all([loadAchievements(clientId, { sync: true }), loadOrgTz(membership.organizationId)]);
  if (!data) return <Alert tone="danger">{t("errors.generic")}</Alert>;
  const fresh = newBadges(data.view);
  // Erst nach dem Laden als gesehen markieren, damit „Neu“ bei diesem Aufruf noch sichtbar ist
  if (fresh.length) await markAchievementsSeen(clientId);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={t("achievements.title")} description={t("achievements.subtitle")} />
      <p className="text-sm text-fg-2" data-testid="achievements-summary">
        <span className="font-semibold text-gold">{t("achievements.summary", { count: data.unlocked, total: data.total })}</span>
      </p>

      {fresh.length > 0 && (
        <Card className="border-gold/50">
          <CardHeader title={t("achievements.newTitle")} />
          <CardBody>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {fresh.slice(0, 6).map(({ metric, badge }) => (
                <li key={badge.key} className="flex min-w-0 items-center gap-2">
                  <BadgeIcon metric={metric} badge={badge} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-tight">{badgeName(t, locale, metric, badge.threshold)}</span>
                    <span className="block text-xs text-fg-3">{t(`achievements.areas.${METRIC_AREA[metric]}` as MessageKey)}</span>
                  </span>
                </li>
              ))}
            </ul>
            {fresh.length > 6 && <p className="mt-3 text-xs text-fg-3">{t("achievements.moreNew", { count: fresh.length - 6 })}</p>}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {data.view.map((m) => {
          const top = [...m.badges].reverse().find((b) => b.unlockedAt) ?? m.badges[0];
          return (
            <Card key={m.metric} data-testid={`achievement-${m.metric}`}>
              <CardBody className="space-y-3">
                <div className="flex items-center gap-3">
                  <BadgeIcon metric={m.metric} badge={top} />
                  <div className="min-w-0">
                    <h2 className="font-semibold">{t(`achievements.metrics.${m.metric}.name` as MessageKey)}</h2>
                    <p className="text-sm text-fg-2">{t(`achievements.metrics.${m.metric}.value` as MessageKey, { value: metricValue(locale, m.metric, m.value) })}</p>
                  </div>
                  <Badge tone={m.unlocked ? "gold" : "neutral"} className="ml-auto shrink-0">{m.unlocked}/{m.badges.length}</Badge>
                </div>
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.progress}
                    aria-label={m.next === null ? t("achievements.allDone") : t("achievements.next", { name: badgeName(t, locale, m.metric, m.next) })}>
                    <div className="h-full rounded-full bg-gold" style={{ width: `${m.progress}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-fg-3">{m.next === null ? t("achievements.allDone") : t("achievements.next", { name: badgeName(t, locale, m.metric, m.next) })}</p>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {m.badges.map((b) => {
                    const label = `${badgeName(t, locale, m.metric, b.threshold)} · ${b.unlockedAt ? t("achievements.unlockedOn", { date: formatDate(b.unlockedAt, locale, tz) }) : t("achievements.locked")}`;
                    return (
                      <li key={b.key} title={label} className="relative">
                        <BadgeIcon metric={m.metric} badge={b} size="sm" />
                        <span className="sr-only">{label}</span>
                        {b.isNew && <span className="absolute -right-1 -top-1 rounded-full bg-gold px-1 text-[10px] font-semibold text-on-gold">{t("achievements.newBadge")}</span>}
                      </li>
                    );
                  })}
                </ul>
              </CardBody>
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-fg-3">{t("achievements.privacyNote")}</p>
    </div>
  );
}

