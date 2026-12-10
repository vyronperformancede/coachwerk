import { Badge, type BadgeTone } from "@/components/ui/feedback";
import type { TranslateFn } from "@/i18n/translate";
import { isOverdue, type CheckinStatus } from "@/lib/checkins/questions";

const tones: Record<CheckinStatus, BadgeTone> = { open: "neutral", submitted: "gold", reviewed: "info", completed: "success" };

export function CheckinStatusBadge({ status, dueDate, today, t }: { status: CheckinStatus; dueDate: string; today: string; t: TranslateFn }) {
  if (isOverdue(status, dueDate, today)) return <Badge tone="warning">{t("checkins.overdue")}</Badge>;
  return <Badge tone={tones[status]}>{t(`checkins.status.${status}`)}</Badge>;
}
