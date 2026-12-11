import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { listingVideoUrl } from "@/server/marketplace";
import { siteAssetUrl, SITE_FORMATS } from "@/lib/site";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { ListingVideoUpload } from "@/components/marketplace/listing-video-upload";
import { removeListingVideoAction, saveListingAction, uploadListingPhotoAction } from "./actions";

export const metadata: Metadata = { title: "Steckbrief" };

const TONE = { draft: "neutral", pending: "warning", approved: "success", rejected: "danger" } as const;

export default async function ListingPage() {
  await requireFeature("marketplace");
  const { membership } = await requirePermission("organization.manage");
  const { t } = await getT();
  const org = membership.organizationId;
  const supabase = await createClient();
  const { data: l } = await supabase.from("coach_listings").select("*").eq("organization_id", org).maybeSingle();
  const status = (l?.review_status ?? "draft") as keyof typeof TONE;
  const photo = siteAssetUrl(l?.photo_path);
  const video = await listingVideoUrl(l?.video_path ?? null);
  const visible = status === "approved" && l?.published && (l?.open_slots ?? 0) > 0;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("marketplace.listing.title")} description={t("marketplace.listing.subtitle")} />
      <div className="flex flex-wrap items-center gap-2" data-testid="listing-status">
        <Badge tone={TONE[status]}>{t(`marketplace.listing.status.${status}` as MessageKey)}</Badge>
        {status === "approved" && (
          <span className="text-sm text-fg-2">
            {visible ? t("marketplace.listing.visibleNow") : !l?.published ? t("marketplace.listing.hiddenUnpublished") : t("marketplace.listing.hiddenNoSlots")}
          </span>
        )}
      </div>
      {status === "rejected" && l?.review_note && <Alert tone="warning">{t("marketplace.listing.reviewNote", { note: l.review_note })}</Alert>}
      <Alert tone="info">{t("marketplace.listing.reviewInfo")}</Alert>

      <Card>
        <CardHeader title={t("marketplace.listing.photo")} />
        <CardBody className="space-y-3">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert
            <img src={photo} alt={t("marketplace.listing.photoAlt", { name: membership.organizationName })} className="size-32 rounded-full object-cover" data-testid="listing-photo" />
          ) : <p className="text-sm text-fg-3">{t("marketplace.listing.noPhoto")}</p>}
          <ActionForm action={uploadListingPhotoAction} submitLabel={t("marketplace.listing.upload")} variant="secondary">
            <Field label={t("marketplace.listing.chooseFile")} hint={t("marketplace.listing.photoHint")}>{(p) => <Input {...p} type="file" name="file" accept="image/jpeg,image/png,image/webp" required />}</Field>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("marketplace.listing.video")} description={t("marketplace.listing.videoHint")} />
        <CardBody className="space-y-3">
          {video ? (
            <video src={video} controls preload="metadata" className="w-full max-w-md rounded-lg bg-black" data-testid="listing-video" />
          ) : <p className="text-sm text-fg-3">{t("marketplace.listing.noVideo")}</p>}
          <ListingVideoUpload organizationId={org} />
          {video && <form action={removeListingVideoAction}><Button type="submit" variant="ghost" size="sm">{t("marketplace.listing.removeVideo")}</Button></form>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("marketplace.listing.content")} />
        <CardBody>
          <ActionForm action={saveListingAction} submitLabel={t("common.save")}>
            <Field label={t("marketplace.listing.headline")}>{(p) => <Input {...p} name="headline" maxLength={120} defaultValue={l?.headline ?? ""} />}</Field>
            <Field label={t("marketplace.listing.bio")}>{(p) => <Textarea {...p} name="bio" rows={6} maxLength={1500} defaultValue={l?.bio ?? ""} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("marketplace.listing.focusAreas")} hint={t("marketplace.listing.onePerLine")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="focus_areas" rows={4} defaultValue={(l?.focus_areas ?? []).join("\n")} />}</Field>
              <Field label={t("marketplace.listing.languages")} hint={t("marketplace.listing.onePerLine")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="languages" rows={4} defaultValue={(l?.languages ?? []).join("\n")} />}</Field>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">{t("marketplace.listing.formats")}</legend>
              <div className="flex flex-wrap gap-x-4">{SITE_FORMATS.map((f) => <Checkbox key={f} name="formats" value={f} defaultChecked={l?.formats.includes(f)} label={t(`website.formatNames.${f}` as MessageKey)} />)}</div>
            </fieldset>
            <Field label={t("marketplace.listing.location")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="location_text" maxLength={120} defaultValue={l?.location_text ?? ""} />}</Field>
            <Field label={t("marketplace.listing.openSlots")} hint={t("marketplace.listing.openSlotsHint")}>{(p) => <Input {...p} type="number" name="open_slots" min={0} max={500} defaultValue={l?.open_slots ?? 0} required />}</Field>
            <div className="rounded-lg border border-gold/50 p-3">
              <Checkbox name="published" defaultChecked={l?.published ?? false} label={t("marketplace.listing.publish")} />
              <p className="text-xs text-fg-3">{t("marketplace.listing.publishHint")}</p>
            </div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
