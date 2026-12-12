import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { publicEnv } from "@/lib/env";
import { requirePermission } from "@/server/auth";
import { loadLeadForms, loadOrgSlug } from "@/server/leads";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { CopyLinkButton } from "@/components/leads/lead-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("applicationForms");

export default async function LeadFormsPage() {
  const { membership } = await requirePermission("leads.manage");
  const { t } = await getT();
  const [forms, orgSlug] = await Promise.all([loadLeadForms(), loadOrgSlug(membership.organizationId)]);
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/app/interessenten" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.title")}</Link>
      <PageHeader title={t("leads.forms.title")} description={t("leads.forms.text")}
        actions={<ButtonLink href="/app/interessenten/formulare/neu"><Plus className="size-4" aria-hidden />{t("leads.forms.new")}</ButtonLink>} />
      <Card>
        {forms.length === 0 ? <EmptyState title={t("leads.forms.empty")} /> : (
          <ul className="divide-y divide-line">
            {forms.map((f) => {
              const url = `${base}/bewerbung/${orgSlug}/${f.slug}`;
              return (
                <li key={f.id} className="space-y-1 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/app/interessenten/formulare/${f.id}`} className="font-medium hover:text-gold">{f.title}</Link>
                    {!f.is_active && <Badge>{t("leads.forms.inactive")}</Badge>}
                    {f.waitlist_only && <Badge tone="info">{t("leads.forms.waitlist")}</Badge>}
                    {f.booking_type_id && !f.waitlist_only && <Badge tone="gold">{t("leads.forms.booking")}</Badge>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-fg-3">
                    <code className="break-all">{url}</code>
                    <CopyLinkButton url={url} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
