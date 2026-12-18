import { Brain, Clock } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { MemoryList } from "@/components/coach-tools/memory-form";

/** M14: Hinweis im Kunden-Chat, wie schnell der Coach in der Regel antwortet. */
export async function ReplyPromiseNote({ organizationId }: { organizationId: string }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("reply_promise", { p_org: organizationId });
  if (!data) return null;
  const { t } = await getT();
  return (
    <p className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2 text-xs text-fg-2 sm:px-5" data-testid="reply-promise-note">
      <Clock className="size-3.5 shrink-0 text-gold" aria-hidden />{t("coachTools.reply.clientNote", { n: data })}
    </p>
  );
}

/** M13: Gemerkte persönliche Infos zum Kunden direkt im Coach-Chat. */
export async function ChatMemoryStrip({ clientId, today }: { clientId: string; today: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("client_memories").select("id, body, remind_on").eq("client_id", clientId)
    .order("remind_on", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(5);
  if (!data?.length) return null;
  const { t } = await getT();
  return (
    <details className="shrink-0 border-b border-line px-3 sm:px-5" data-testid="chat-memory">
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-fg-2 hover:text-fg">
        <Brain className="size-4 text-gold" aria-hidden />{t("coachTools.memory.chatTitle")} ({data.length})
      </summary>
      <div className="pb-3"><MemoryList rows={data} today={today} compact /></div>
    </details>
  );
}
