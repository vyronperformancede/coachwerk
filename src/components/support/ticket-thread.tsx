import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { FileText } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/feedback";
import type { SupportAttachment } from "@/server/support-files";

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

export async function TicketThread({ messages, attachments = [] }: {
  messages: { id: string; is_staff: boolean; body: string; created_at: string }[]; attachments?: SupportAttachment[];
}) {
  const { t, locale } = await getT();
  return (
    <ol className="space-y-3">
      {messages.map((m) => (
        <li key={m.id} className={`rounded-lg border p-4 ${m.is_staff ? "border-gold/40 bg-gold/5" : "border-line bg-bg-2"}`}>
          <p className="mb-1 text-xs text-fg-3">{m.is_staff ? t("support.fromSupport") : t("support.fromRequester")} · {formatDateTime(m.created_at, locale)}</p>
          <p className="whitespace-pre-wrap text-sm">{m.body}</p>
          {attachments.some((a) => a.message_id === m.id) && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("bizTools.support.attachments")}>
              {attachments.filter((a) => a.message_id === m.id).map((a) => (
                <li key={a.id}>
                  <a href={`/api/support/attachments/${a.id}`} target="_blank" rel="noopener noreferrer"
                    className="flex max-w-60 items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs hover:border-gold/60">
                    {a.mime_type.startsWith("image/")
                      // eslint-disable-next-line @next/next/no-img-element -- private Datei über kurzlebige Signed URL
                      ? <img src={`/api/support/attachments/${a.id}`} alt="" className="size-10 rounded object-cover" loading="lazy" />
                      : <FileText className="size-5 shrink-0 text-fg-3" aria-hidden />}
                    <span className="min-w-0 truncate">{a.file_name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}
