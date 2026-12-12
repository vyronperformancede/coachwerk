import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadLibraryItem } from "@/server/library";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { LibraryContent } from "@/components/library/library-content";
import { AcknowledgeButton, MarkLibraryRead } from "@/components/library/library-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("document");

export default async function ClientDocumentPage({ params }: PageProps<"/kunde/dokumente/[id]">) {
  const { id } = await params;
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  // RLS liefert nur freigegebene, an diesen Kunden gerichtete Einträge
  const item = await loadLibraryItem(id);
  if (!item || item.organization_id !== membership.organizationId || item.status !== "published") notFound();
  const supabase = await createClient();
  const { data: read } = await supabase.from("library_reads").select("acknowledged_at, acknowledged_version").eq("item_id", id).eq("client_id", clientId).maybeSingle();
  const acknowledged = read?.acknowledged_version === item.version;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <MarkLibraryRead itemId={item.id} />
      <Link href="/kunde/dokumente" className="inline-flex min-h-11 items-center gap-2 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("library.client.back")}
      </Link>
      <PageHeader title={item.title} description={[t(`library.kinds.${item.kind}`), item.category].filter(Boolean).join(" · ")} />
      <Card>
        <CardBody className="space-y-4">
          {item.description && <p className="text-sm text-fg-2">{item.description}</p>}
          <LibraryContent item={item} t={t} />
        </CardBody>
      </Card>
      {item.require_ack && (
        acknowledged && read?.acknowledged_at
          ? <Alert tone="success">{t("library.client.acknowledged", { date: formatDate(read.acknowledged_at, locale) })}</Alert>
          : (
            <Card>
              <CardBody className="space-y-3">
                <p className="text-sm text-fg-2">{t("library.client.ackPrompt")}</p>
                <AcknowledgeButton itemId={item.id} />
              </CardBody>
            </Card>
          )
      )}
    </div>
  );
}
