import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { listingVideoUrl, loadCoachFinderProfile } from "@/server/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { ListingSummary } from "@/components/marketplace/listing-card";

export const metadata: Metadata = { title: "Coach finden" };

export default async function CoachProfilePage({ params }: PageProps<"/kunde/coach-finden/[org]">) {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { org } = await params;
  const { t } = await getT();
  const id = z.string().uuid().safeParse(org);
  const listing = id.success ? await loadCoachFinderProfile(id.data) : null;
  const video = listing ? await listingVideoUrl(listing.videoPath) : null;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/kunde/coach-finden" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("marketplace.finder.back")}</Link>
      {!listing ? <EmptyState title={t("marketplace.finder.notFound")} /> : (
        <Card>
          <CardBody className="space-y-4" data-testid="coach-profile">
            <ListingSummary listing={listing} t={t} full />
            {video && (
              <div className="space-y-1">
                <p className="text-sm font-medium">{t("marketplace.finder.video")}</p>
                <video src={video} controls preload="metadata" playsInline className="w-full rounded-lg bg-black" />
              </div>
            )}
            <Alert tone="info">{t("marketplace.finder.requestSoon")}</Alert>
            <p className="text-xs text-fg-3">{t("marketplace.finder.privacy")}</p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
