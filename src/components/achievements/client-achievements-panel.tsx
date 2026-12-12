import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { loadAchievements } from "@/server/achievements";
import { recentBadges } from "@/lib/achievements";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { BadgeIcon, badgeName } from "./badge";

/** Kundenakte: zuletzt erreichte Abzeichen des Kunden (nur lesend). */
export async function ClientAchievementsPanel({ clientId, tz }: { clientId: string; tz: string }) {
  const { t, locale } = await getT();
  const data = await loadAchievements(clientId, { sync: true });
  if (!data) return null;
  const recent = recentBadges(data.view, 6);
  return (
    <Card data-testid="client-achievements">
      <CardHeader title={t("achievements.title")} description={t("achievements.coachSummary", { count: data.unlocked, total: data.total })} />
      <CardBody className="space-y-3">
        {recent.length === 0 ? <p className="text-sm text-fg-2">{t("achievements.coachNone")}</p> : (
          <ul className="space-y-2">
            {recent.map(({ metric, badge }) => (
              <li key={badge.key} className="flex items-center gap-3">
                <BadgeIcon metric={metric} badge={badge} size="sm" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{badgeName(t, locale, metric, badge.threshold)}</span>
                  <span className="block text-xs text-fg-3">{t("achievements.unlockedOn", { date: formatDate(badge.unlockedAt!, locale, tz) })}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-fg-3">{t("achievements.coachHint")}</p>
      </CardBody>
    </Card>
  );
}
