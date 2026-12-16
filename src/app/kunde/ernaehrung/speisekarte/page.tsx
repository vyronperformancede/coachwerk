import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { createClient } from "@/lib/supabase/server";
import { isoDateInTz } from "@/lib/training-schedule";
import { menuScanStatus } from "@/server/menu-scan";
import { Alert } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { MenuScanner } from "./scanner";
import { MenuScanConsentForm } from "./consent-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("menuScan.title") };
}

/** Speisekarten-Scanner: Foto der Restaurantkarte → Gerichte, die zu den restlichen Makros des Tages passen. */
export default async function MenuScanPage() {
  const { clientId, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const status = await menuScanStatus(membership.organizationId);
  if (status.state === "off" || status.state === "trial") redirect("/kunde/ernaehrung");
  const { t } = await getT();
  const supabase = await createClient();
  const { data: settings } = await supabase.from("client_nutrition_settings").select("hide_calories").eq("client_id", clientId).maybeSingle();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("menuScan.title")}</h1>
        <p className="text-sm text-fg-3">{t("menuScan.subtitle")}</p>
      </div>
      {status.state === "no_consent" ? (
        <Card>
          <CardHeader title={t("menuScan.consentTitle")} description={t("menuScan.consentText")} />
          <CardBody><MenuScanConsentForm /></CardBody>
        </Card>
      ) : status.state === "limit" ? (
        <Alert tone="info">{t("menuScan.errors.limit")}</Alert>
      ) : (
        <MenuScanner today={isoDateInTz(new Date())} hideCalories={settings?.hide_calories ?? false} remainingScans={Math.max(0, status.limit - status.used)} />
      )}
    </div>
  );
}
