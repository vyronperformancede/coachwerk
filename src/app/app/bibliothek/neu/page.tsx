import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadLibraryFacets, loadTargetOptions } from "@/server/library";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { LibraryItemForm } from "@/components/library/library-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newLibraryItem");

export default async function NewLibraryItemPage() {
  const { membership } = await requirePermission("library.manage");
  const { t } = await getT();
  const [options, facets] = await Promise.all([loadTargetOptions(membership.organizationId), loadLibraryFacets(membership.organizationId)]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("library.newTitle")} />
      <Card>
        <CardBody>
          <LibraryItemForm clients={options.clients} groups={options.groups} categories={facets.categories}
            initial={{ kind: "file", title: "", description: "", category: "", tags: "", body: "", url: "", status: "draft", audience: "all_clients", availableFrom: "", requireAck: false, targetClients: [], targetGroups: [] }} />
        </CardBody>
      </Card>
    </div>
  );
}
