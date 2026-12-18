import Link from "next/link";
import { Megaphone, MessageCircle, Plus, Search, Settings2 } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadConversations, loadMessagingSettings, loadOrgTimezone, searchMessages } from "@/server/messaging";
import { replyLight } from "@/lib/coach-tools/reply-promise";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { ConversationList } from "@/components/messages/conversation-list";
import { MessageSearchResults } from "@/components/messages/search-results";
import { requestTime } from "@/lib/time";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("messages");

export default async function MessagesPage({ searchParams }: PageProps<"/app/nachrichten">) {
  const { user, membership } = await requirePermission("messages.use");
  const { t } = await getT();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const archived = sp.archiv === "1";
  const [conversations, tz, results, settings] = await Promise.all([
    loadConversations(user.id, { archived }),
    loadOrgTimezone(membership.organizationId),
    q.trim().length >= 2 ? searchMessages(q) : Promise.resolve(null),
    loadMessagingSettings(membership.organizationId),
  ]);
  const now = requestTime();
  const promise = settings?.reply_promise_hours ?? null;
  const waiting = (c: (typeof conversations)[number]) => {
    if (c.kind !== "direct" || !c.lastMessageAt || !c.preview || c.preview.mine || c.preview.deleted || c.preview.kind === "system") return null;
    return { light: replyLight(c.lastMessageAt, promise, now), hours: Math.floor((now - Date.parse(c.lastMessageAt)) / 3_600_000) };
  };

  return (
    <>
      <PageHeader title={archived ? t("messages.archivedTitle") : t("messages.title")} description={t("messages.subtitle")}
        actions={
          <>
            <ButtonLink href="/app/nachrichten/einstellungen" variant="secondary"><Settings2 className="size-4" aria-hidden />{t("messages.settingsLink")}</ButtonLink>
            <ButtonLink href="/app/nachrichten/rundnachrichten" variant="secondary"><Megaphone className="size-4" aria-hidden />{t("broadcasts.link")}</ButtonLink>
            <ButtonLink href="/app/nachrichten/neu"><Plus className="size-4" aria-hidden />{t("messages.newGroup")}</ButtonLink>
          </>
        } />
      {sp.error === "noAccount" && <Alert tone="warning" className="mb-4">{t("messages.errors.noAccount")}</Alert>}
      {sp.error === "forbidden" && <Alert tone="danger" className="mb-4">{t("messages.startError")}</Alert>}

      <form role="search" className="mb-4 flex gap-2" action="/app/nachrichten">
        <label htmlFor="msg-search" className="sr-only">{t("messages.search")}</label>
        <Input id="msg-search" name="q" type="search" defaultValue={q} placeholder={t("messages.searchPlaceholder")} maxLength={100} minLength={2} />
        <button type="submit" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-fg-2 hover:text-fg">
          <Search className="size-4" aria-hidden /><span className="sr-only">{t("messages.search")}</span>
        </button>
      </form>

      {results ? (
        <MessageSearchResults q={q} results={results} conversations={conversations} basePath="/app/nachrichten" clearHref="/app/nachrichten" tz={tz} />
      ) : (
        <Card className="overflow-hidden">
          {conversations.length === 0 ? (
            <EmptyState icon={<MessageCircle className="size-6" aria-hidden />} title={t("messages.empty")} text={t("messages.emptyText")} />
          ) : (
            <ConversationList basePath="/app/nachrichten" tz={tz} now={now}
              items={conversations.map((c) => ({ id: c.id, kind: c.kind, title: c.title, lastMessageAt: c.lastMessageAt, unread: c.unread, muted: c.muted, memberCount: c.members.length, preview: c.preview, waiting: waiting(c) }))} />
          )}
        </Card>
      )}
      <p className="mt-4 text-sm">
        <Link href={archived ? "/app/nachrichten" : "/app/nachrichten?archiv=1"} className="text-gold hover:underline">
          {archived ? t("messages.showActive") : t("messages.showArchived")}
        </Link>
      </p>
    </>
  );
}
