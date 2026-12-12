import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Scanner } from "./scanner";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkin");

export default async function ScannerPage({ searchParams }: PageProps<"/app/studio/scanner">) {
  const { membership } = await requirePermission("studio.checkin");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const now = new Date();
  const [{ data: locations }, { data: classes }, tz] = await Promise.all([
    supabase.from("locations").select("id, name").eq("organization_id", membership.organizationId).eq("is_active", true).order("name"),
    supabase.from("studio_classes").select("id, title, starts_at, location_id").eq("organization_id", membership.organizationId).is("cancelled_at", null)
      .gte("ends_at", new Date(now.getTime() - 3_600_000).toISOString()).lte("starts_at", new Date(now.getTime() + 2 * 3_600_000).toISOString()).order("starts_at"),
    loadOrgTz(membership.organizationId),
  ]);
  const stunde = typeof sp.stunde === "string" ? sp.stunde : "";
  const preset = (classes ?? []).find((c) => c.id === stunde);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/app/studio" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("studio.title")}</Link>
      <PageHeader title={t("studio.scanner")} description={t("studio.scannerHint")} />
      {!locations?.length ? <EmptyState title={t("studio.noLocations")} /> : (
        <Scanner locations={locations} initialLocation={preset?.location_id ?? locations[0].id} initialClass={preset?.id ?? ""}
          classes={(classes ?? []).map((c) => ({ id: c.id, location_id: c.location_id, label: `${formatDateTime(c.starts_at, locale, tz)} · ${c.title}` }))} />
      )}
    </div>
  );
}
