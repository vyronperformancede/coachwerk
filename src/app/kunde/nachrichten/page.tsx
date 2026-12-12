import { MessageCircle, Search } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadConversations, loadOrgTimezone, searchMessages } from "@/server/messaging";
import { openClientChatAction } from "@/server/messaging-actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { ConversationList } from "@/components/messages/conversation-list";
import { MessageSearchResults } from "@/components/messages/search-results";
import { requestTime } from "@/lib/time";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("messages");

export default async function ClientMessagesPage({ searchParams }: PageProps<"/kunde/nachrichten">) {
  const { user, membership } = await requireClient();
  const { t } = await getT();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const [conversations, tz, results] = await Promise.all([
    loadConversations(user.id),
    loadOrgTimezone(membership.organizationId),
    q.trim().length >= 2 ? searchMessages(q) : Promise.resolve(null),
  ]);
  const hasDirect = conversations.some((c) => c.kind === "direct");
  const startForm = (
    <form action={openClientChatAction}><Button type="submit"><MessageCircle className="size-4" aria-hidden />{t("messages.clientStart")}</Button></form>
  );

  return (
    <>
      <PageHeader title={t("messages.title")} description={t("messages.clientSubtitle")} actions={hasDirect || conversations.length === 0 ? undefined : startForm} />
      {sp.error === "1" && <Alert tone="danger" className="mb-4">{t("messages.startError")}</Alert>}
      {conversations.length > 0 && (
        <form role="search" className="mb-4 flex gap-2" action="/kunde/nachrichten">
          <label htmlFor="msg-search" className="sr-only">{t("messages.search")}</label>
          <Input id="msg-search" name="q" type="search" defaultValue={q} placeholder={t("messages.searchPlaceholder")} maxLength={100} minLength={2} />
          <button type="submit" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-fg-2 hover:text-fg">
            <Search className="size-4" aria-hidden /><span className="sr-only">{t("messages.search")}</span>
          </button>
        </form>
      )}
      {results ? (
        <MessageSearchResults q={q} results={results} conversations={conversations} basePath="/kunde/nachrichten" clearHref="/kunde/nachrichten" tz={tz} />
      ) : (
        <Card className="overflow-hidden">
          {conversations.length === 0 ? (
            <EmptyState icon={<MessageCircle className="size-6" aria-hidden />} title={t("messages.clientStart")} text={t("messages.clientStartText")} action={startForm} />
          ) : (
            <ConversationList basePath="/kunde/nachrichten" tz={tz} now={requestTime()}
              items={conversations.map((c) => ({ id: c.id, kind: c.kind, title: c.title, lastMessageAt: c.lastMessageAt, unread: c.unread, muted: c.muted, memberCount: c.members.length, preview: c.preview }))} />
          )}
        </Card>
      )}
    </>
  );
}
