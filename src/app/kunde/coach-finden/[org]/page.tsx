import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { ACTIVE_REQUEST, listingVideoUrl, loadCoachFinderProfile, loadCoachFinderReviews, loadMyCoachRequest } from "@/server/marketplace";
import { requestCoachAction } from "@/server/marketplace-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ListingSummary } from "@/components/marketplace/listing-card";
import { RatingSummary, ReviewItem, ReviewPolicy } from "@/components/marketplace/reviews";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("findCoach");

export default async function CoachProfilePage({ params }: PageProps<"/kunde/coach-finden/[org]">) {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { org } = await params;
  const { t, locale } = await getT();
  const id = z.string().uuid().safeParse(org);
  const listing = id.success ? await loadCoachFinderProfile(id.data) : null;
  const [video, mine, reviews] = await Promise.all([
    listing ? listingVideoUrl(listing.videoPath) : null, loadMyCoachRequest(), listing ? loadCoachFinderReviews(listing.organizationId) : [],
  ]);
  const active = mine && ACTIVE_REQUEST.includes(mine.status) ? mine : null;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/kunde/coach-finden" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("marketplace.finder.back")}</Link>
      {!listing ? <EmptyState title={t("marketplace.finder.notFound")} /> : (
        <Card>
          <CardBody className="space-y-4" data-testid="coach-profile">
            <ListingSummary listing={listing} t={t} locale={locale} full />
            {video && (
              <div className="space-y-1">
                <p className="text-sm font-medium">{t("marketplace.finder.video")}</p>
                <video src={video} controls preload="metadata" playsInline className="w-full rounded-lg bg-black" />
              </div>
            )}
            {active ? (
              <div className="space-y-2">
                <Alert tone="info">{active.organizationId === listing.organizationId ? t("marketplace.request.activeHere") : t("marketplace.request.activeOther")}</Alert>
                <Link href="/kunde/coach-finden/anfrage" className={buttonClasses("secondary")}>{t("marketplace.request.toRequest")}</Link>
              </div>
            ) : (
              <div className="space-y-2 border-t border-line pt-4">
                <h2 className="font-semibold">{t("marketplace.request.formTitle")}</h2>
                <ActionForm action={requestCoachAction} submitLabel={t("marketplace.request.send")} hidden={{ org: listing.organizationId }}>
                  <Field label={t("marketplace.request.message")}>{(p) => <Textarea {...p} name="message" rows={5} maxLength={1000} required placeholder={t("marketplace.request.messagePlaceholder")} />}</Field>
                  <Checkbox name="consent" required label={t("marketplace.request.consent")} />
                </ActionForm>
              </div>
            )}
            <p className="text-xs text-fg-3">{t("marketplace.finder.privacy")}</p>
          </CardBody>
        </Card>
      )}
      {listing && (
        <Card>
          <CardBody className="space-y-4" data-testid="coach-reviews">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">{t("marketplace.reviews.title")}</h2>
              <RatingSummary avg={listing.ratingAvg} count={listing.ratingCount} t={t} locale={locale} />
            </div>
            <ReviewPolicy t={t} />
            {reviews.length > 0 && (
              <div className="space-y-3">
                {reviews.map((r) => <ReviewItem key={r.id} review={r} coachName={listing.name} t={t} locale={locale} />)}
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
