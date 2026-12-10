import { Badge, type BadgeTone } from "@/components/ui/feedback";
import type { TranslateFn } from "@/i18n/translate";
import type { Database } from "@/lib/supabase/database.types";

type Status = Database["public"]["Enums"]["client_status"];
const tones: Record<Status, BadgeTone> = {
  prospect: "info", invited: "neutral", onboarding: "gold", active: "success",
  paused: "warning", cancelled: "danger", completed: "neutral", archived: "neutral",
};

export function ClientStatusBadge({ status, t }: { status: Status; t: TranslateFn }) {
  return <Badge tone={tones[status]}>{t(`clients.statuses.${status}`)}</Badge>;
}
