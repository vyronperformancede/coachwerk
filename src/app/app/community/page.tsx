import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { createSpaceAction, moderateAction, resolveReportAction, saveRulesAction, unbanMemberAction } from "@/server/community-actions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("community");

export default async function CommunityAdminPage() {
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const canManage = permissions.has("clients.manage");
  const tz = await loadOrgTz(membership.organizationId);
  const [{ data: spaces }, { data: settings }, { data: groups }, { data: reports }, { data: bans }] = await Promise.all([
    supabase.from("community_spaces").select("id, name, description, posting, group_id, client_groups(name), community_posts(count)")
      .eq("organization_id", membership.organizationId).is("archived_at", null).order("created_at"),
    supabase.from("community_settings").select("rules").eq("organization_id", membership.organizationId).maybeSingle(),
    canManage ? supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name") : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    canManage ? supabase.from("community_reports")
      .select("id, reason, note, created_at, post_id, comment_id, community_posts(body, space_id, author_name), community_comments(body, author_name, community_posts(space_id))")
      .eq("organization_id", membership.organizationId).is("resolved_at", null).order("created_at").limit(100)
      : Promise.resolve({ data: [] }),
    canManage ? supabase.from("community_bans").select("user_id, created_at").eq("organization_id", membership.organizationId).order("created_at")
      : Promise.resolve({ data: [] as { user_id: string; created_at: string }[] }),
  ]);
  const banIds = (bans ?? []).map((b) => b.user_id);
  const { data: banProfiles } = banIds.length
    ? await supabase.from("community_profiles").select("user_id, display_name").eq("organization_id", membership.organizationId).in("user_id", banIds)
    : { data: [] as { user_id: string; display_name: string }[] };
  const banName = new Map((banProfiles ?? []).map((b) => [b.user_id, b.display_name]));
  type R = { id: string; reason: string; note: string | null; created_at: string; post_id: string | null; comment_id: string | null;
    community_posts: { body: string; space_id: string; author_name: string } | null;
    community_comments: { body: string; author_name: string; community_posts: { space_id: string } | null } | null };
  const openReports = (reports ?? []) as unknown as R[];

  return (
    <div className="space-y-6">
      <PageHeader title={t("community.title")} description={t("community.subtitle")} />
      {!settings && canManage && <p className="rounded-lg border border-warning/40 p-3 text-sm text-warning">{t("community.rulesMissing")}</p>}

      <Card>
        <CardHeader title={t("community.spaces")} />
        <CardBody>
          {!spaces?.length ? <EmptyState icon={<MessagesSquare className="size-6" aria-hidden />} title={t("community.noSpaces")} /> : (
            <ul className="divide-y divide-line">
              {spaces.map((s) => {
                const count = (s.community_posts as unknown as { count: number }[])?.[0]?.count ?? 0;
                const group = (s.client_groups as unknown as { name: string } | null)?.name;
                return (
                  <li key={s.id}><Link href={`/app/community/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-gold">
                    <span className="min-w-0"><span className="block font-medium">{s.name}</span>
                      <span className="text-sm text-fg-3">{group ? t("community.groupSpace", { name: group }) : t("community.allClients")} · {t("community.postCount", { count })}</span></span>
                    {s.posting === "staff" && <Badge>{t("community.postingStaff")}</Badge>}
                  </Link></li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      {canManage && (
        <>
          <Card>
            <CardHeader title={t("community.reports")} description={t("community.reportsHint")} />
            <CardBody>
              {!openReports.length ? <p className="text-sm text-fg-3">{t("community.noReports")}</p> : (
                <ul className="divide-y divide-line">
                  {openReports.map((r) => {
                    const spaceId = r.community_posts?.space_id ?? r.community_comments?.community_posts?.space_id ?? "";
                    const body = r.community_posts?.body ?? r.community_comments?.body ?? "";
                    const author = r.community_posts?.author_name ?? r.community_comments?.author_name ?? "";
                    return (
                      <li key={r.id} className="space-y-2 py-3">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <Badge tone="warning">{t(`community.reasons.${r.reason}` as MessageKey)}</Badge>
                          <span className="text-fg-3">{formatDateTime(r.created_at, locale, tz)} · {author}</span>
                        </div>
                        <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm">{body}</p>
                        {r.note && <p className="text-xs text-fg-3">{t("community.reportNote")}: {r.note}</p>}
                        <div className="flex flex-wrap gap-2">
                          {spaceId && (
                            <form action={moderateAction}>
                              <input type="hidden" name="spaceId" value={spaceId} />
                              {r.post_id ? <input type="hidden" name="postId" value={r.post_id} /> : <input type="hidden" name="commentId" value={r.comment_id ?? ""} />}
                              <input type="hidden" name="op" value="hide" /><input type="hidden" name="reportId" value={r.id} />
                              <Button type="submit" variant="danger" size="sm">{t("community.hideAndResolve")}</Button>
                            </form>
                          )}
                          <form action={resolveReportAction}><input type="hidden" name="id" value={r.id} />
                            <Button type="submit" variant="ghost" size="sm">{t("community.dismissReport")}</Button></form>
                          {spaceId && <Link href={`/app/community/${spaceId}`} className="inline-flex h-9 items-center px-3 text-sm text-fg-2 hover:text-gold">{t("community.openSpace")}</Link>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>

          {(bans ?? []).length > 0 && (
            <Card>
              <CardHeader title={t("community.bans")} description={t("community.bansHint")} />
              <CardBody>
                <ul className="divide-y divide-line">
                  {(bans ?? []).map((b) => (
                    <li key={b.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>{banName.get(b.user_id) ?? t("community.unknownMember")} <span className="text-fg-3">· {formatDateTime(b.created_at, locale, tz)}</span></span>
                      <form action={unbanMemberAction}><input type="hidden" name="userId" value={b.user_id} />
                        <Button type="submit" variant="ghost" size="sm">{t("community.unban")}</Button></form>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader title={t("community.newSpace")} />
              <CardBody>
                <ActionForm action={createSpaceAction} submitLabel={t("community.createSpace")} resetOnSuccess>
                  <Field label={t("community.spaceName")}>{(p) => <Input {...p} name="name" required maxLength={80} />}</Field>
                  <Field label={t("community.spaceDescription")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={1000} />}</Field>
                  <Field label={t("community.audience")}>{(p) => (
                    <Select {...p} name="groupId" defaultValue="">
                      <option value="">{t("community.allClients")}</option>
                      {(groups ?? []).map((g) => <option key={g.id} value={g.id}>{t("community.groupSpace", { name: g.name })}</option>)}
                    </Select>
                  )}</Field>
                  <Field label={t("community.posting")}>{(p) => (
                    <Select {...p} name="posting" defaultValue="all">
                      <option value="all">{t("community.postingAll")}</option>
                      <option value="staff">{t("community.postingStaff")}</option>
                    </Select>
                  )}</Field>
                </ActionForm>
              </CardBody>
            </Card>
            <Card className="min-w-0">
              <CardHeader title={t("community.rules")} description={t("community.rulesHint")} />
              <CardBody>
                <ActionForm action={saveRulesAction} submitLabel={t("common.save")}>
                  <Field label={t("community.rules")}>{(p) => <Textarea {...p} name="rules" required maxLength={4000} className="min-h-48" defaultValue={settings?.rules ?? t("community.defaultRules")} />}</Field>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
