import type { Locale } from "@/i18n/config";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { avgSpeedKmh } from "@/lib/habits";
import { Badge } from "@/components/ui/feedback";

export interface ActivityRow {
  id: string; activity_type: string; custom_type: string | null; status: string; performed_on: string | null; planned_date: string | null;
  duration_min: number | null; distance_km: number | null; avg_heart_rate: number | null; rpe: number | null; steps: number | null; notes: string | null;
}

export function activityName(a: { activity_type: string; custom_type: string | null }, t: TranslateFn) {
  return a.custom_type || t(`activities.types.${a.activity_type}` as MessageKey);
}

export function ActivityHistory({ rows, t, locale }: { rows: ActivityRow[]; t: TranslateFn; locale: Locale }) {
  if (!rows.length) return <p className="text-sm text-fg-3">{t("activities.empty")}</p>;
  return (
    <ul className="divide-y divide-line" data-testid="activity-history">
      {rows.map((a) => {
        const speed = avgSpeedKmh(a.distance_km === null ? null : Number(a.distance_km), a.duration_min === null ? null : Number(a.duration_min));
        const parts = [
          a.duration_min !== null ? `${formatNumber(Number(a.duration_min), locale)} min` : null,
          a.distance_km !== null ? `${formatNumber(Number(a.distance_km), locale, 2)} km` : null,
          speed !== null ? t("activities.speed", { speed: formatNumber(speed, locale, 1) }) : null,
          a.avg_heart_rate !== null ? `Ø ${a.avg_heart_rate} bpm` : null,
          a.rpe !== null ? `RPE ${a.rpe}` : null,
          a.steps !== null ? `${formatNumber(a.steps, locale)} ${t("activities.steps")}` : null,
        ].filter(Boolean);
        return (
          <li key={a.id} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{activityName(a, t)}</span>
              <span className="flex items-center gap-2 text-xs text-fg-3">
                {formatDate((a.performed_on ?? a.planned_date)!, locale)}
                {a.status === "skipped" && <Badge>{t("activities.statuses.skipped")}</Badge>}
              </span>
            </div>
            {parts.length > 0 && <p className="text-fg-2">{parts.join(" · ")}</p>}
            {a.notes && <p className="mt-0.5 whitespace-pre-wrap text-fg-3">{a.notes}</p>}
          </li>
        );
      })}
    </ul>
  );
}
