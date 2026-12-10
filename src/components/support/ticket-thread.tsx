import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Badge, type BadgeTone } from "@/components/ui/feedback";

export const statusTone: Record<string, BadgeTone> = { open: "warning", in_progress: "info", waiting: "gold", resolved: "success", closed: "neutral" };

export async function TicketHeaderInfo({ ticket }: { ticket: { category: string; priority: string; status: string; created_at: string } }) {
  const { t, locale } = await getT();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-fg-2">
      <Badge tone={statusTone[ticket.status] ?? "neutral"}>{t(`support.statuses.${ticket.status}` as MessageKey)}</Badge>
      <Badge>{t(`support.categories.${ticket.category}` as MessageKey)}</Badge>
      <span>{t("support.priority")}: {t(`support.priorities.${ticket.priority}` as MessageKey)}</span>
      <span className="text-fg-3">{formatDateTime(ticket.created_at, locale)}</span>
    </div>
  );
}

export async function TicketThread({ messages }: { messages: { id: string; is_staff: boolean; body: string; created_at: string }[] }) {
  const { t, locale } = await getT();
  return (
    <ol className="space-y-3">
      {messages.map((m) => (
        <li key={m.id} className={`rounded-lg border p-4 ${m.is_staff ? "border-gold/40 bg-gold/5" : "border-line bg-bg-2"}`}>
          <p className="mb-1 text-xs text-fg-3">{m.is_staff ? t("support.fromSupport") : t("support.fromRequester")} · {formatDateTime(m.created_at, locale)}</p>
          <p className="whitespace-pre-wrap text-sm">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}
