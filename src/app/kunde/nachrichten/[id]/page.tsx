import { notFound } from "next/navigation";
import { requireClient } from "@/server/auth";
import { loadConversation, loadOrgTimezone } from "@/server/messaging";
import { ChatPage } from "@/components/messages/chat-page";
import { pageMetadata } from "@/lib/page-meta";
import { ReplyPromiseNote } from "@/components/coach-tools/chat-banners";

export const generateMetadata = () => pageMetadata("messages");

export default async function ClientConversationPage({ params, searchParams }: PageProps<"/kunde/nachrichten/[id]">) {
  const { user, membership } = await requireClient();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const conversation = await loadConversation(id, user.id);
  if (!conversation) notFound();
  const tz = await loadOrgTimezone(membership.organizationId);
  const before = typeof sp.before === "string" && !Number.isNaN(Date.parse(sp.before)) ? sp.before : undefined;
  return <ChatPage conversation={conversation} userId={user.id} area="kunde" before={before} tz={tz} canModerate={false}
    banner={conversation.kind === "direct" ? <ReplyPromiseNote organizationId={conversation.organizationId} /> : undefined} />;
}
