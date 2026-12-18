import { notFound } from "next/navigation";
import { requirePermission } from "@/server/auth";
import { loadConversation, loadGroupCandidates, loadOrgTimezone } from "@/server/messaging";
import { ChatPage } from "@/components/messages/chat-page";
import { pageMetadata } from "@/lib/page-meta";
import { ChatMemoryStrip } from "@/components/coach-tools/chat-banners";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";

export const generateMetadata = () => pageMetadata("messages");

export default async function CoachConversationPage({ params, searchParams }: PageProps<"/app/nachrichten/[id]">) {
  const { user, membership } = await requirePermission("messages.use");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const conversation = await loadConversation(id, user.id);
  if (!conversation) notFound();
  const [tz, candidates] = await Promise.all([
    loadOrgTimezone(membership.organizationId),
    conversation.isAdmin && conversation.kind !== "direct" ? loadGroupCandidates(membership.organizationId, user.id) : Promise.resolve({ clients: [], staff: [] }),
  ]);
  const before = typeof sp.before === "string" && !Number.isNaN(Date.parse(sp.before)) ? sp.before : undefined;
  return (
    <ChatPage conversation={conversation} userId={user.id} area="app" before={before} tz={tz}
      canModerate={membership.role === "owner"} staff={{ candidates }}
      banner={conversation.kind === "direct" && conversation.clientId ? <ChatMemoryStrip clientId={conversation.clientId} today={isoDateInTz(new Date(requestTime()), tz)} /> : undefined} />
  );
}
