import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { Badge, type BadgeTone } from "@/components/ui/feedback";

const tones: Record<string, BadgeTone> = { draft: "neutral", pending: "warning", active: "success", cancelled: "info", ended: "neutral", void: "neutral" };

export function ContractStatusBadge({ status, t }: { status: string; t: TranslateFn }) {
  return <Badge tone={tones[status] ?? "neutral"}>{t(`contracts.statuses.${status}` as MessageKey)}</Badge>;
}
