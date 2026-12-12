import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadGroupCandidates } from "@/server/messaging";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { GroupForm } from "@/components/messages/messaging-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newGroup");

export default async function NewGroupPage() {
  const { user, membership } = await requirePermission("messages.use");
  const { t } = await getT();
  const candidates = await loadGroupCandidates(membership.organizationId, user.id);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("messages.group.title")} description={t("messages.group.subtitle")} />
      <Card><CardBody><GroupForm candidates={candidates} /></CardBody></Card>
    </div>
  );
}
