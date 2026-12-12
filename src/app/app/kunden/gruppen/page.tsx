import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { DeleteGroupButton, NewGroupForm } from "@/components/clients/crm-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("clientGroups");

export default async function GroupsPage() {
  const { membership, permissions } = await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("client_groups").select("id, name, client_group_members(count)").eq("organization_id", membership.organizationId).order("name");
  const groups = data ?? [];
  const canManage = permissions.has("clients.manage");
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/kunden" className="text-sm text-fg-2 hover:text-gold">← {t("clients.title")}</Link>
      <PageHeader title={t("clients.groups.title")} description={t("clients.groups.subtitle")} />
      <Card>
        <CardBody>
          {groups.length === 0 ? <EmptyState title={t("clients.groups.empty")} /> : (
            <ul className="divide-y divide-line">
              {groups.map((g) => {
                const count = (g.client_group_members as unknown as { count: number }[])?.[0]?.count ?? 0;
                return (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <Link href={`/app/gruppen/${g.id}`} className="font-medium hover:text-gold">{g.name}</Link>
                    <span className="flex items-center gap-3 text-sm text-fg-3">
                      {t("clients.groups.members", { count })}
                      {canManage && <DeleteGroupButton id={g.id} />}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
      {canManage && <Card><CardHeader title={t("clients.groups.new")} /><CardBody><NewGroupForm /></CardBody></Card>}
    </div>
  );
}
