import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { getProfile } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { MfaPanel, PrivacyPanel, ProfileForm } from "@/app/app/einstellungen/forms";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function ClientSettingsPage() {
  const profile = await getProfile();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("settings.title")} />
      <Card><CardHeader title={t("settings.profile")} /><CardBody>
        <ProfileForm initial={{ full_name: profile?.full_name ?? "", locale: profile?.locale ?? "de", theme: profile?.theme ?? "dark", unit_system: profile?.unit_system ?? "metric" }} />
      </CardBody></Card>
      <Card><CardHeader title={t("auth.mfa.title")} /><CardBody><MfaPanel /></CardBody></Card>
      <Card><CardHeader title={t("settings.privacy")} /><CardBody><PrivacyPanel /></CardBody></Card>
    </div>
  );
}
