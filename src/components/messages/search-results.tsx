import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { Card } from "@/components/ui/card";
import type { ConversationSummary } from "@/server/messaging";

/** Treffer der Nachrichtensuche, gruppiert nach Unterhaltung. */
export async function MessageSearchResults({ q, results, conversations, basePath, clearHref, tz }: {
  q: string; results: { id: string; conversation_id: string; body: string | null; created_at: string }[];
  conversations: ConversationSummary[]; basePath: string; clearHref: string; tz: string;
}) {
  const { t, locale } = await getT();
  const titles = new Map(conversations.map((c) => [c.id, c.title]));
  return (
    <section aria-labelledby="search-title" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="search-title" className="text-sm font-medium">{t("messages.searchResults", { q })}</h2>
        <Link href={clearHref} className="text-sm text-gold hover:underline">{t("messages.clearSearch")}</Link>
      </div>
      {results.length === 0 ? <p className="text-sm text-fg-2">{t("messages.searchEmpty")}</p> : (
        <Card className="divide-y divide-line overflow-hidden">
          {results.map((r) => (
            <Link key={r.id} href={`${basePath}/${r.conversation_id}#msg-${r.id}`} className="block px-4 py-3 hover:bg-surface-2">
              <span className="flex justify-between gap-2 text-xs text-fg-3">
                <span className="truncate font-medium text-fg-2">{titles.get(r.conversation_id) ?? t("messages.title")}</span>
                <time dateTime={r.created_at}>{formatDateTime(r.created_at, locale, tz)}</time>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-sm">{r.body}</span>
            </Link>
          ))}
        </Card>
      )}
    </section>
  );
}
