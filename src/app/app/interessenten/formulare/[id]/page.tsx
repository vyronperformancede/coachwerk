import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { publicEnv } from "@/lib/env";
import { requirePermission } from "@/server/auth";
import { loadLeadForm, loadOrgSlug } from "@/server/leads";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { CopyLinkButton, DeleteLeadFormButton, LeadFormEditor } from "@/components/leads/lead-forms";
import { loadBookingOptions } from "../booking-options";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("editForm");

export default async function EditLeadFormPage({ params }: PageProps<"/app/interessenten/formulare/[id]">) {
  const { id } = await params;
  const { membership } = await requirePermission("leads.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t } = await getT();
  const [form, options, orgSlug] = await Promise.all([loadLeadForm(id), loadBookingOptions(membership.organizationId), loadOrgSlug(membership.organizationId)]);
  if (!form) notFound();
  const url = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/bewerbung/${orgSlug}/${form.slug}`;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/app/interessenten/formulare" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.forms.title")}</Link>
      <PageHeader title={form.title} actions={<DeleteLeadFormButton id={form.id} />} />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-fg-2">{t("leads.forms.publicLink")}:</span>
        <a href={url} target="_blank" rel="noopener" className="break-all text-gold hover:underline">{url}</a>
        <CopyLinkButton url={url} />
      </div>
      <Card><CardBody><LeadFormEditor form={form} bookingOptions={options} /></CardBody></Card>
    </div>
  );
}
