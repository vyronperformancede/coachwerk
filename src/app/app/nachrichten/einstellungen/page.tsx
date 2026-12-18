import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadMessagingSettings, loadSnippets } from "@/server/messaging";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { MessagingSettingsForm, SnippetForm, SnippetItem } from "@/components/messages/messaging-forms";
import { pageMetadata } from "@/lib/page-meta";
import { Badge } from "@/components/ui/feedback";
import { chatReplyOrgState, loadMyReplyStyle } from "@/server/chat-reply";
import { OrgChatReplyForm, ReplyStyleForm } from "@/components/messages/chat-reply-forms";
import { ReplyPromiseForm } from "@/components/coach-tools/reply-promise-form";

export const generateMetadata = () => pageMetadata("messageSettings");

export default async function MessagingSettingsPage() {
  const { user, membership, permissions } = await requirePermission("messages.use");
  const { t } = await getT();
  const canManage = permissions.has("organization.manage");
  const [settings, snippets, aiState] = await Promise.all([loadMessagingSettings(membership.organizationId), loadSnippets(), chatReplyOrgState(membership.organizationId)]);
  const styleNotes = aiState === "org_disabled" || aiState === "ready" ? await loadMyReplyStyle(membership.organizationId, user.id) : "";
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("messages.settings.title")} description={t("messages.settings.subtitle")} />
      <Card>
        <CardHeader title={t("messages.snippets.title")} description={t("messages.snippets.text")} />
        {snippets.length === 0 ? <EmptyState title={t("messages.snippets.empty")} /> : (
          <ul className="divide-y divide-line border-b border-line">
            {snippets.map((s) => (
              <SnippetItem key={s.id} snippet={{ id: s.id, title: s.title, body: s.body, shared: s.owner_id === null }}
                editable={s.owner_id === user.id || (s.owner_id === null && canManage)} />
            ))}
          </ul>
        )}
        <CardBody><SnippetForm canShare={canManage} /></CardBody>
      </Card>
      <Card id="antwortzeit" data-testid="reply-promise-settings">
        <CardHeader title={t("coachTools.reply.settingTitle")} description={t("coachTools.reply.settingText")} />
        <CardBody><ReplyPromiseForm hours={settings?.reply_promise_hours ?? null} editable={canManage} /></CardBody>
      </Card>
      {aiState !== "off" && (
        <Card id="ki-antworten" data-testid="chat-reply-settings">
          <CardHeader title={t("chatReply.settings.title")} description={t("chatReply.settings.text")}
            action={<Badge tone={aiState === "ready" ? "success" : "neutral"}>{aiState === "ready" ? t("ai.settings.statusOn") : t("ai.settings.statusOff")}</Badge>} />
          <CardBody className="space-y-4">
            {aiState === "trial" ? <p className="text-sm text-fg-2">{t("chatReply.settings.trial")}</p> : (
              <>
                <p className="text-sm text-fg-2">{t("chatReply.settings.notes")}</p>
                {canManage && <OrgChatReplyForm enabled={aiState === "ready"} />}
                <ReplyStyleForm notes={styleNotes} />
              </>
            )}
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title={t("messages.settings.hours")} description={t("messages.settings.subtitle")} />
        <CardBody>
          <MessagingSettingsForm editable={canManage} settings={settings ? {
            business_hours: settings.business_hours as Record<string, { from: string; to: string }[]>,
            away_mode: settings.away_mode, away_text: settings.away_text, welcome_enabled: settings.welcome_enabled, welcome_text: settings.welcome_text,
          } : null} />
        </CardBody>
      </Card>
    </div>
  );
}
