import Link from "next/link";
import { ArrowLeft, Megaphone, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { Avatar } from "@/components/ui/feedback";
import { loadConversation, loadLinkOptions, loadMessages, loadReadStates, loadSnippets, type LinkOption } from "@/server/messaging";
import { chatReplyChatState } from "@/server/chat-reply";
import { ChatView } from "./chat-view";
import { ChatFrame } from "./chat-frame";
import { ConversationAdmin, ConversationPersonalControls } from "./conversation-admin";

type Conversation = NonNullable<Awaited<ReturnType<typeof loadConversation>>>;

/** Gemeinsame Chat-Seite für Coach- und Kundenbereich. */
export async function ChatPage({ conversation, userId, area, before, tz, canModerate, staff, banner }: {
  conversation: Conversation; userId: string; area: "app" | "kunde"; before?: string; tz: string; canModerate: boolean; banner?: React.ReactNode;
  staff?: { candidates: { clients: { id: string; name: string }[]; staff: { id: string; name: string }[] } };
}) {
  const { t } = await getT();
  const base = area === "app" ? "/app/nachrichten" : "/kunde/nachrichten";
  const [{ messages, hasMore }, readStates, linkOptions, snippets, aiReply] = await Promise.all([
    loadMessages(conversation.id, before),
    conversation.readReceipts ? loadReadStates(conversation.id) : Promise.resolve({}),
    conversation.clientId ? loadLinkOptions(conversation.clientId) : Promise.resolve([] as LinkOption[]),
    area === "app" ? loadSnippets() : Promise.resolve([]),
    area === "app" && conversation.kind === "direct" && conversation.canPost ? chatReplyChatState(conversation.organizationId, conversation.clientId) : Promise.resolve(null),
  ]);
  const olderHref = hasMore && messages[0] ? `${base}/${conversation.id}?before=${encodeURIComponent(messages[0].createdAt)}` : null;
  const Icon = conversation.kind === "announcement" ? Megaphone : Users;

  return (
    <ChatFrame>
      <header className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-2 sm:px-5">
        <Link href={base} className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg">
          <ArrowLeft className="size-5" aria-hidden /><span className="sr-only">{t("messages.back")}</span>
        </Link>
        {conversation.kind === "direct" ? <Avatar name={conversation.title || "?"} size={36} /> : (
          <span className="flex size-9 items-center justify-center rounded-full border border-line bg-bg-2 text-gold"><Icon className="size-4" aria-hidden /></span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{conversation.title}</h1>
          <p className="truncate text-xs text-fg-3">
            {t(`messages.kinds.${conversation.kind}` as MessageKey)} · {t("messages.memberCount", { count: conversation.members.length })}
          </p>
        </div>
        {area === "app" && conversation.clientId && (
          <Link href={`/app/kunden/${conversation.clientId}`} className="hidden text-sm text-gold hover:underline sm:inline">{t("clients.profile")}</Link>
        )}
      </header>
      {banner}

      <details className="shrink-0 border-b border-line px-3 sm:px-5">
        <summary className="flex min-h-10 cursor-pointer items-center text-sm text-fg-2 hover:text-fg">{t("messages.group.manage")}</summary>
        <div className="max-h-[50dvh] space-y-4 overflow-y-auto overscroll-contain pb-4">
          <ConversationPersonalControls conversationId={conversation.id} muted={conversation.muted} me={userId} leaveHref={base}
            canLeave={conversation.kind !== "direct"} />
          {staff && conversation.isAdmin && (
            <ConversationAdmin conversationId={conversation.id} kind={conversation.kind} title={conversation.rawTitle ?? ""} archived={conversation.archived}
              readReceipts={conversation.readReceipts} members={conversation.members} me={userId} candidates={staff.candidates} />
          )}
          {!(staff && conversation.isAdmin) && (
            <ul className="flex flex-wrap gap-2 text-xs text-fg-2">
              {conversation.members.map((m) => <li key={m.userId} className="rounded-full border border-line px-2 py-1">{m.displayName}</li>)}
            </ul>
          )}
        </div>
      </details>

      <ChatView
        conversationId={conversation.id} kind={conversation.kind} me={userId} names={conversation.allNames}
        messages={messages} olderHref={olderHref} canPost={conversation.canPost} archived={conversation.archived}
        canModerate={canModerate} readReceipts={conversation.readReceipts} readStates={readStates}
        linkOptions={linkOptions} snippets={snippets.map((s) => ({ id: s.id, title: s.title, body: s.body }))} area={area} tz={tz}
        aiReply={aiReply}
      />
    </ChatFrame>
  );
}
