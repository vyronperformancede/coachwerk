import Link from "next/link";
import { ArrowLeft, Download, Video } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { getProfile, requireClient } from "@/server/auth";
import { reviewDisplayName } from "@/lib/marketplace";
import { ACTIVE_REQUEST, IMPORT_CATEGORIES, loadMyCoachRequest, loadMyCoachReview } from "@/server/marketplace";
import {
  agreeRequestAction, cancelPausedSubscriptionAction, declineRequestAction, deleteReviewAction, endCoachingAction, importDataAction, respondSlotAction, submitReviewAction,
} from "@/server/marketplace-actions";
import { siteAssetUrl } from "@/lib/site";
import { hasStarted } from "@/lib/marketplace";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { buttonClasses } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { requestWhen } from "@/components/marketplace/request-time";
import { ReviewItem, ReviewPolicy, StarInput } from "@/components/marketplace/reviews";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("coachRequest");

/** Eigene Anfrage: Terminvorschlag annehmen, Kalendereintrag, Zustimmung, Rücknahme. */
export default async function MyCoachRequestPage() {
  await requireClient();
  const { t, locale } = await getT();
  const r = await loadMyCoachRequest();
  const back = <Link href="/kunde/coach-finden" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("marketplace.finder.back")}</Link>;
  if (!r) return <div className="mx-auto max-w-3xl space-y-4">{back}<EmptyState title={t("marketplace.request.none")} /></div>;
  const active = ACTIVE_REQUEST.includes(r.status);
  const linked = r.status === "linked";
  const catList = (r.importCategories ?? []).map((c) => t(`marketplace.request.categories.${c}` as MessageKey)).join(", ");
  const photo = siteAssetUrl(r.photoPath);
  const started = hasStarted(r.startsAt);
  const reviewable = linked || r.status === "ended";
  const [{ eligible, review }, profile] = reviewable ? await Promise.all([loadMyCoachReview(r.id), getProfile()]) : [{ eligible: false, review: null }, null];
  const shownName = review?.storedName ?? reviewDisplayName(profile?.full_name);
  const REVIEW_TONE = { pending: "warning", approved: "success", rejected: "danger", removed: "danger" } as const;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {back}
      <PageHeader title={t("marketplace.request.title")} />
      <Card>
        <CardBody className="space-y-4" data-testid="my-request">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert */}
            {photo ? <img src={photo} alt={t("marketplace.finder.photoAlt", { name: r.coachName })} className="size-14 rounded-full object-cover" /> : null}
            <div>
              <p className="font-semibold">{r.coachName}</p>
              <p className="text-xs text-fg-3">{formatDate(r.createdAt, locale)}</p>
            </div>
          </div>
          <Alert tone={active || linked ? "info" : "warning"}>{t(`marketplace.request.status.${r.status}` as MessageKey)}</Alert>
          {r.closedReason && !active && <p className="text-sm text-fg-2">{t("marketplace.request.reason", { reason: r.closedReason })}</p>}

          {r.startsAt && r.endsAt && ["proposed", "scheduled"].includes(r.status) && (
            <div className="space-y-2 rounded-lg border border-line p-3">
              <p className="font-medium" data-testid="request-when">{requestWhen(t, locale, r.startsAt, r.endsAt)}</p>
              {r.proposalNote && <p className="text-sm text-fg-2">{t("marketplace.request.note", { note: r.proposalNote })}</p>}
              <div className="flex flex-wrap gap-2">
                {r.meetingUrl && r.status === "scheduled" && (
                  <a href={r.meetingUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary")}><Video className="size-4" aria-hidden />{t("marketplace.request.videoLink")}</a>
                )}
                {r.status === "scheduled" && (
                  <a href="/kunde/coach-finden/anfrage/ics" download className={buttonClasses("secondary")}><Download className="size-4" aria-hidden />{t("marketplace.request.ics")}</a>
                )}
              </div>
              {r.status === "proposed" && (
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={respondSlotAction} submitLabel={t("marketplace.request.accept")} hidden={{ id: r.id, accept: "yes" }} />
                  <ActionForm action={respondSlotAction} submitLabel={t("marketplace.request.otherTime")} variant="secondary" hidden={{ id: r.id, accept: "no" }} />
                </div>
              )}
            </div>
          )}

          {r.status === "scheduled" && (
            <div className="space-y-2 rounded-lg border border-gold/50 p-3">
              <p className="text-sm text-fg-2">{t("marketplace.request.agreeHint")}</p>
              {r.coachAgreedAt && <p className="text-sm text-gold">{t("marketplace.request.coachAgreed")}</p>}
              {r.userAgreedAt ? <p className="text-sm">{t("marketplace.request.youAgreed")}</p>
                : started ? <ActionForm action={agreeRequestAction} submitLabel={t("marketplace.request.agree")} hidden={{ id: r.id }} />
                : <p className="text-xs text-fg-3">{t("marketplace.request.agreeAfter")}</p>}
            </div>
          )}
          {r.status === "agreed" && <Alert tone="success">{t("marketplace.request.agreedNext")}</Alert>}

          {r.billingState !== "none" && (
            <Alert tone={r.billingState === "failed" ? "danger" : "info"}><span data-testid="billing-state">{t(`marketplace.request.billing.${r.billingState}` as MessageKey)}</span></Alert>
          )}

          <div>
            <p className="text-xs text-fg-3">{t("marketplace.request.yourMessage")}</p>
            <p className="whitespace-pre-line text-sm">{r.message}</p>
          </div>
        </CardBody>
      </Card>
      {linked && (
        <Card>
          <CardHeader title={t("marketplace.request.importTitle")} description={r.importedAt ? undefined : t("marketplace.request.importHint")} />
          <CardBody>
            {r.importedAt ? <p className="text-sm" data-testid="imported">{catList ? t("marketplace.request.importedList", { list: catList }) : t("marketplace.request.importedNone")}</p> : (
              <ActionForm action={importDataAction} submitLabel={t("marketplace.request.importButton")} hidden={{ id: r.id }}>
                <fieldset className="space-y-1">
                  {IMPORT_CATEGORIES.map((c) => <Checkbox key={c} name="categories" value={c} defaultChecked label={t(`marketplace.request.categories.${c}` as MessageKey)} />)}
                </fieldset>
              </ActionForm>
            )}
          </CardBody>
        </Card>
      )}
      {reviewable && (
        <Card>
          <CardHeader title={review ? t("marketplace.reviews.form.yours") : t("marketplace.reviews.form.title")} description={review ? undefined : t("marketplace.reviews.form.hint")} />
          <CardBody className="space-y-4" data-testid="my-review">
            {review && (
              <div className="space-y-2">
                <Badge tone={REVIEW_TONE[review.status]}>{t(`marketplace.reviews.form.status.${review.status}` as MessageKey)}</Badge>
                {review.note && ["rejected", "removed"].includes(review.status) && <p className="text-sm text-fg-2">{t("marketplace.reviews.form.note", { note: review.note })}</p>}
                <ReviewItem review={review} coachName={r.coachName} t={t} locale={locale} />
              </div>
            )}
            {review?.status === "removed" ? <p className="text-sm text-fg-3">{t("marketplace.reviews.form.removedHint")}</p>
              : eligible ? (
                <ActionForm action={submitReviewAction} submitLabel={review ? t("marketplace.reviews.form.update") : t("marketplace.reviews.form.submit")} hidden={{ id: r.id }}
                  className={review ? "border-t border-line pt-4" : undefined}>
                  <StarInput name="rating" defaultValue={review?.rating} legend={t("marketplace.reviews.form.rating")} t={t} />
                  <Field label={t("marketplace.reviews.form.body")} optionalLabel={t("common.optional")}>{(p) => (
                    <Textarea {...p} name="body" rows={5} maxLength={1500} defaultValue={review?.body ?? ""} placeholder={t("marketplace.reviews.form.bodyPlaceholder")} />
                  )}</Field>
                  <Checkbox name="show_name" defaultChecked={review?.showName ?? true}
                    label={shownName ? t("marketplace.reviews.form.showName", { name: shownName }) : t("marketplace.reviews.form.showNameGeneric")} />
                  {review && <p className="text-xs text-fg-3">{t("marketplace.reviews.form.editHint")}</p>}
                </ActionForm>
              ) : !review && <p className="text-sm text-fg-3">{linked ? t("marketplace.reviews.form.notYet") : t("marketplace.reviews.form.expired")}</p>}
            {review && review.status !== "removed" && (
              <ActionForm action={deleteReviewAction} submitLabel={t("marketplace.reviews.form.delete")} variant="secondary" hidden={{ id: review.id }} />
            )}
            <ReviewPolicy t={t} />
          </CardBody>
        </Card>
      )}
      {["paused", "pause_pending"].includes(r.billingState) && (
        <Card>
          <CardHeader title={t("marketplace.request.cancelSub")} description={t("marketplace.request.cancelSubHint")} />
          <CardBody>
            <ActionForm action={cancelPausedSubscriptionAction} submitLabel={t("marketplace.request.cancelSub")} variant="secondary">
              <Checkbox name="confirm" required label={t("marketplace.request.cancelSubConfirm")} />
            </ActionForm>
          </CardBody>
        </Card>
      )}
      {linked ? (
        <Card>
          <CardHeader title={t("marketplace.request.endTitle")} description={t("marketplace.request.endHint")} />
          <CardBody>
            <ActionForm action={endCoachingAction} submitLabel={t("marketplace.request.endButton")} variant="secondary" hidden={{ id: r.id }}>
              <Field label={t("marketplace.request.endReason")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="reason" rows={2} maxLength={500} />}</Field>
            </ActionForm>
          </CardBody>
        </Card>
      ) : active ? (
        <Card>
          <CardHeader title={t("marketplace.request.withdraw")} />
          <CardBody><ActionForm action={declineRequestAction} submitLabel={t("marketplace.request.withdraw")} variant="secondary" hidden={{ id: r.id, reason: "" }} /></CardBody>
        </Card>
      ) : <Link href="/kunde/coach-finden" className={buttonClasses("secondary")}>{t("marketplace.request.findOther")}</Link>}
    </div>
  );
}
