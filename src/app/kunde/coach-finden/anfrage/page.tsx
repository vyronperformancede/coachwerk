import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, Video } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { requireClient } from "@/server/auth";
import { ACTIVE_REQUEST, loadMyCoachRequest } from "@/server/marketplace";
import { agreeRequestAction, declineRequestAction, respondSlotAction } from "@/server/marketplace-actions";
import { siteAssetUrl } from "@/lib/site";
import { hasStarted } from "@/lib/marketplace";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { buttonClasses } from "@/components/ui/button";
import { requestWhen } from "@/components/marketplace/request-time";

export const metadata: Metadata = { title: "Coach-Anfrage" };

/** Eigene Anfrage: Terminvorschlag annehmen, Kalendereintrag, Zustimmung, Rücknahme. */
export default async function MyCoachRequestPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { t, locale } = await getT();
  const r = await loadMyCoachRequest();
  const back = <Link href="/kunde/coach-finden" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("marketplace.finder.back")}</Link>;
  if (!r) return <div className="mx-auto max-w-3xl space-y-4">{back}<EmptyState title={t("marketplace.request.none")} /></div>;
  const active = ACTIVE_REQUEST.includes(r.status);
  const photo = siteAssetUrl(r.photoPath);
  const started = hasStarted(r.startsAt);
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
          <Alert tone={active ? "info" : "warning"}>{t(`marketplace.request.status.${r.status}` as MessageKey)}</Alert>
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

          <div>
            <p className="text-xs text-fg-3">{t("marketplace.request.yourMessage")}</p>
            <p className="whitespace-pre-line text-sm">{r.message}</p>
          </div>
        </CardBody>
      </Card>
      {active ? (
        <Card>
          <CardHeader title={t("marketplace.request.withdraw")} />
          <CardBody><ActionForm action={declineRequestAction} submitLabel={t("marketplace.request.withdraw")} variant="secondary" hidden={{ id: r.id, reason: "" }} /></CardBody>
        </Card>
      ) : <Link href="/kunde/coach-finden" className={buttonClasses("secondary")}>{t("marketplace.request.findOther")}</Link>}
    </div>
  );
}
