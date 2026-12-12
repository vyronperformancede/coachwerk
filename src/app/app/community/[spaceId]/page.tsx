import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadFeed } from "@/server/community";
import { archiveSpaceAction } from "@/server/community-actions";
import { CommunityFeed } from "@/components/community/feed";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("community");

export default async function CommunitySpacePage({ params }: PageProps<"/app/community/[spaceId]">) {
  const { spaceId } = await params;
  const { user, membership, permissions } = await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: space } = await supabase.from("community_spaces").select("id, name, description, posting, archived_at").eq("id", spaceId).maybeSingle();
  if (!space || space.archived_at) notFound();
  const [posts, tz] = await Promise.all([loadFeed(spaceId, user.id), loadOrgTz(membership.organizationId)]);
  const moderator = permissions.has("clients.manage");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/community" className="text-sm text-fg-2 hover:text-gold">← {t("community.title")}</Link>
      <PageHeader title={space.name} description={space.description ?? undefined}
        actions={moderator ? (
          <form action={archiveSpaceAction}><input type="hidden" name="id" value={space.id} />
            <Button type="submit" variant="ghost" size="sm">{t("community.archiveSpace")}</Button></form>
        ) : undefined} />
      <CommunityFeed spaceId={spaceId} posts={posts} me={user.id} moderator={moderator} canPost staff tz={tz} />
    </div>
  );
}
