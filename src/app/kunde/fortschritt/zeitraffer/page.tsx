import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { loadPhotos } from "@/server/progress";
import { loadAppBranding } from "@/server/app-branding";
import { ButtonLink } from "@/components/ui/button";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { TimelapseBuilder } from "./timelapse-builder";

export const generateMetadata = () => pageMetadata("timelapse");

export default async function TimelapsePage() {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const features = await loadOrgFeatures(membership.organizationId);
  const locked = membership.kind === "personal" && !features.has("progress_photos");
  const supabase = await createClient();
  const [photos, branding] = await Promise.all([
    locked ? Promise.resolve([]) : loadPhotos(supabase, clientId),
    membership.kind === "personal" ? Promise.resolve(null) : loadAppBranding(membership.organizationId),
  ]);
  const items = photos.filter((p) => p.view !== "custom").map((p) => ({ fileId: p.file_id, view: p.view, date: p.date, label: formatDate(p.date, locale) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={t("everyday.timelapse.title")} description={t("everyday.timelapse.lead")}
        actions={<ButtonLink href="/kunde/fortschritt" variant="secondary">{t("common.back")}</ButtonLink>} />
      {locked ? <Alert tone="info">{t("everyday.timelapse.locked")}</Alert> : (
        <TimelapseBuilder photos={items} accent={branding?.accent ?? brand.gold} brandName={branding?.appName ?? brand.productName} />
      )}
    </div>
  );
}
