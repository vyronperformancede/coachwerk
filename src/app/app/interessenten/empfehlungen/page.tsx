import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { requirePermission } from "@/server/auth";
import { loadClientOptions } from "@/server/calendar";
import { loadOrgSlug, loadReferralCodes } from "@/server/leads";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { CopyLinkButton, ReferralCodeForm, ToggleReferralButton } from "@/components/leads/lead-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("referralCodes");

export default async function ReferralsPage() {
  const { membership } = await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const [codes, clients, orgSlug] = await Promise.all([loadReferralCodes(), loadClientOptions(membership.organizationId), loadOrgSlug(membership.organizationId)]);
  const base = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/bewerbung/${orgSlug}`;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/interessenten" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("leads.title")}</Link>
      <PageHeader title={t("leads.referrals.title")} description={t("leads.referrals.text")} />
      <Card>
        <CardHeader title={t("leads.referrals.add")} />
        <CardBody><ReferralCodeForm clients={clients} /></CardBody>
      </Card>
      <Card>
        {codes.length === 0 ? <p className="p-4 text-sm text-fg-2">{t("leads.referrals.empty")}</p> : (
          <ul className="divide-y divide-line">
            {codes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-mono text-sm">{c.code}
                    {c.is_active ? <Badge tone="success">{t("leads.referrals.active")}</Badge> : <Badge>{t("leads.forms.inactive")}</Badge>}</p>
                  <p className="text-xs text-fg-3">{[c.label, c.clients ? `${c.clients.first_name} ${c.clients.last_name}`.trim() : null, formatDate(c.created_at, locale)].filter(Boolean).join(" · ")}</p>
                </div>
                <CopyLinkButton url={`${base}?ref=${c.code}`} />
                <ToggleReferralButton id={c.id} active={c.is_active} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
