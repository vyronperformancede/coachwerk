import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { Badge } from "@/components/ui/feedback";
import { deadlineState } from "@/lib/admin-ops/privacy-deadline";

/** Frist einer Datenschutzanfrage (ein Monat ab Eingang) mit Ampel. */
export async function DeadlineBadge({ createdAt, status }: { createdAt: string; status: string }) {
  const { t, locale } = await getT();
  const s = deadlineState(createdAt, status, new Date());
  if (s.tone === "done") return null;
  const tone = s.tone === "overdue" || s.tone === "urgent" ? "danger" : s.tone === "soon" ? "warning" : "neutral";
  const left = s.daysLeft === -1 ? t("adminOps.deadline.overdueOne")
    : s.daysLeft < 0 ? t("adminOps.deadline.overdue", { days: -s.daysLeft })
      : s.daysLeft === 0 ? t("adminOps.deadline.today")
        : s.daysLeft === 1 ? t("adminOps.deadline.leftOne") : t("adminOps.deadline.left", { days: s.daysLeft });
  return <Badge tone={tone}>{t("adminOps.deadline.due", { date: formatDate(s.deadline, locale) })} · {left}</Badge>;
}
