import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { listingVideoUrl, type CoachListingCard } from "@/server/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ListingSummary } from "@/components/marketplace/listing-card";
import { reviewListingAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("listings");

type Row = CoachListingCard & { slug: string; submittedAt?: string; status?: string; reviewedAt?: string; note?: string | null };

export default async function AdminListingsPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_list_listings");
  const d = (data ?? { pending: [], recent: [], visible: 0, min: 5 }) as unknown as { pending: Row[]; recent: Row[]; visible: number; min: number };
  const videos = await Promise.all(d.pending.map((l) => listingVideoUrl(l.videoPath)));
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("marketplace.admin.title")} description={t("marketplace.admin.subtitle")} />
      <Alert tone="info">{t("marketplace.admin.visibleCount", { count: d.visible, min: d.min })}</Alert>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("marketplace.admin.pending")}</h2>
        <p className="text-sm text-fg-3">{t("marketplace.admin.checklist")}</p>
        {d.pending.length === 0 ? <EmptyState title={t("marketplace.admin.empty")} /> : d.pending.map((l, i) => (
          <Card key={l.organizationId}>
            <CardBody className="space-y-4" data-testid="listing-review">
              <p className="text-xs text-fg-3">/{l.slug} · {l.submittedAt ? t("marketplace.admin.submitted", { date: formatDate(l.submittedAt, locale) }) : ""}</p>
              <ListingSummary listing={l} t={t} locale={locale} full />
              {videos[i] && <video src={videos[i]!} controls preload="metadata" className="w-full max-w-md rounded-lg bg-black" />}
              <ActionForm action={reviewListingAction} submitLabel={t("common.save")} hidden={{ org: l.organizationId }}>
                <Field label={t("marketplace.admin.decision")}>{(p) => (
                  <Select {...p} name="decision" defaultValue="approve">
                    <option value="approve">{t("marketplace.admin.approve")}</option>
                    <option value="reject">{t("marketplace.admin.reject")}</option>
                  </Select>
                )}</Field>
                <Field label={t("marketplace.admin.note")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" rows={2} maxLength={1000} />}</Field>
              </ActionForm>
            </CardBody>
          </Card>
        ))}
      </section>
      {d.recent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("marketplace.admin.recent")}</h2>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {d.recent.map((l) => (
              <li key={l.organizationId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{l.name} <span className="text-fg-3">/{l.slug}</span></span>
                <span className="flex items-center gap-2">
                  <span className="text-fg-3">{t("marketplace.admin.slots", { count: l.openSlots })}</span>
                  <Badge tone={l.status === "approved" ? "success" : "danger"}>{t(`marketplace.listing.status.${l.status}` as MessageKey)}</Badge>
                  {l.reviewedAt && <span className="text-fg-3">{formatDate(l.reviewedAt, locale)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
