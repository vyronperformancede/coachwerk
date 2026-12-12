import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadFeed } from "@/server/community";
import { CommunityFeed } from "@/components/community/feed";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("community");

export default async function ClientSpacePage({ params }: PageProps<"/kunde/community/[spaceId]">) {
  const { spaceId } = await params;
  const { user, membership } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  // RLS: nur mit Community-Profil und (bei Gruppenbereichen) Gruppenmitgliedschaft lesbar
  const { data: space } = await supabase.from("community_spaces").select("id, name, description, posting").eq("id", spaceId).is("archived_at", null).maybeSingle();
  if (!space) notFound();
  const [posts, tz] = await Promise.all([loadFeed(spaceId, user.id), loadOrgTz(membership.organizationId)]);
  return (
    <div className="space-y-6">
      <Link href="/kunde/community" className="text-sm text-fg-2 hover:text-gold">← {t("community.title")}</Link>
      <PageHeader title={space.name} description={space.description ?? undefined} />
      <CommunityFeed spaceId={spaceId} posts={posts} me={user.id} moderator={false} canPost={space.posting === "all"} staff={false} tz={tz} />
    </div>
  );
}
