import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { Badge, type BadgeTone } from "@/components/ui/feedback";

const tones: Record<string, BadgeTone> = { open: "warning", paid: "success", failed: "danger", refunded: "neutral", partially_refunded: "info", void: "neutral" };

export function PaymentStatusBadge({ status, overdue, t }: { status: string; overdue?: boolean; t: TranslateFn }) {
  if (overdue) return <Badge tone="danger">{t("payments.overdue")}</Badge>;
  return <Badge tone={tones[status] ?? "neutral"}>{t(`payments.statuses.${status}` as MessageKey)}</Badge>;
}
