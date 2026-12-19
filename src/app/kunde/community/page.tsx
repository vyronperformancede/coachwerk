import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { joinCommunityAction, leaveCommunityAction, unblockMemberAction } from "@/server/community-actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("community");

export default async function ClientCommunityPage() {
  const { user, membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: profile }, { data: settings }, { data: ban }] = await Promise.all([
    supabase.from("community_profiles").select("display_name").eq("organization_id", membership.organizationId).eq("user_id", user.id).maybeSingle(),
    supabase.from("community_settings").select("rules").eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("community_bans").select("created_at").eq("organization_id", membership.organizationId).eq("user_id", user.id).maybeSingle(),
  ]);
  if (ban) {
    return (<><PageHeader title={t("community.title")} /><EmptyState icon={<MessagesSquare className="size-6" aria-hidden />} title={t("community.banned")} text={t("community.bannedHint")} /></>);
  }

  if (!settings) {
    return (<><PageHeader title={t("community.title")} /><EmptyState icon={<MessagesSquare className="size-6" aria-hidden />} title={t("community.notOpen")} /></>);
  }

  const rules = (
    <Card><CardHeader title={t("community.rules")} /><CardBody><p className="whitespace-pre-wrap text-sm text-fg-2">{settings.rules}</p></CardBody></Card>
  );

  if (!profile) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("community.title")} description={t("community.clientIntro")} />
        {rules}
        <Card><CardHeader title={t("community.joinTitle")} description={t("community.joinHint")} /><CardBody>
          <ActionForm action={joinCommunityAction} submitLabel={t("community.join")}>
            <Field label={t("community.displayName")} hint={t("community.displayNameHint")}>{(p) => <Input {...p} name="display_name" required minLength={2} maxLength={40} />}</Field>
            <Checkbox name="accept" required label={t("community.acceptRules")} />
          </ActionForm>
        </CardBody></Card>
      </div>
    );
  }

  const [{ data: spaces }, { data: blocks }] = await Promise.all([
    supabase.from("community_spaces").select("id, name, description").is("archived_at", null).order("created_at"),
    supabase.from("community_blocks").select("blocked_id, blocked_name").eq("organization_id", membership.organizationId).eq("user_id", user.id).order("created_at"),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title={t("community.title")} description={t("community.clientSubtitle", { name: profile.display_name })} />
      <Card>
        {!spaces?.length ? <CardBody><EmptyState title={t("community.noSpaces")} /></CardBody> : (
          <ul className="divide-y divide-line">
            {spaces.map((s) => (
              <li key={s.id}><Link href={`/kunde/community/${s.id}`} className="block min-h-14 px-4 py-3 hover:bg-surface-2">
                <span className="block font-medium">{s.name}</span>
                {s.description && <span className="text-sm text-fg-3">{s.description}</span>}
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
      {rules}
      <Card><CardHeader title={t("community.blockedTitle")} description={t("community.blockedHint")} /><CardBody>
        {!blocks?.length ? <p className="text-sm text-fg-3">{t("community.noneBlocked")}</p> : (
          <ul className="divide-y divide-line">
            {blocks.map((b) => (
              <li key={b.blocked_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{b.blocked_name}</span>
                <form action={unblockMemberAction}><input type="hidden" name="blockedId" value={b.blocked_id} />
                  <Button type="submit" variant="secondary" size="sm">{t("community.unblock")}</Button></form>
              </li>
            ))}
          </ul>
        )}
      </CardBody></Card>
      <Card><CardHeader title={t("community.profile")} /><CardBody className="space-y-6">
        <ActionForm action={joinCommunityAction} submitLabel={t("common.save")} variant="secondary">
          <Field label={t("community.displayName")} hint={t("community.displayNameHint")}>{(p) => <Input {...p} name="display_name" required minLength={2} maxLength={40} defaultValue={profile.display_name} />}</Field>
          <input type="hidden" name="accept" value="on" />
        </ActionForm>
        <form action={leaveCommunityAction} className="space-y-2 border-t border-line pt-4">
          <p className="text-sm text-fg-2">{t("community.leaveHint")}</p>
          <Checkbox name="deleteContent" label={t("community.deleteMyContent")} />
          <Button type="submit" variant="danger" size="sm">{t("community.leave")}</Button>
        </form>
      </CardBody></Card>
    </div>
  );
}
