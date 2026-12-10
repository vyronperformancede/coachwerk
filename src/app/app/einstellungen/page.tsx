import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getProfile, requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { MfaPanel, OrganizationForm, PrivacyPanel, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  const { membership, permissions } = await requireStaff();
  const profile = await getProfile();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: org } = permissions.has("organization.manage")
    ? await supabase.from("organizations").select("name, legal_name, address_line1, postal_code, city, vat_id, accent_color").eq("id", membership.organizationId).single()
    : { data: null };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("settings.title")} />
      <Card>
        <CardHeader title={t("settings.profile")} />
        <CardBody>
          <ProfileForm initial={{ full_name: profile?.full_name ?? "", locale: profile?.locale ?? "de", theme: profile?.theme ?? "dark", unit_system: profile?.unit_system ?? "metric" }} />
        </CardBody>
      </Card>
      {org && (
        <Card id="organisation">
          <CardHeader title={t("settings.organization")} />
          <CardBody><OrganizationForm initial={org} /></CardBody>
        </Card>
      )}
      <Card>
        <CardHeader title={t("auth.mfa.title")} />
        <CardBody><MfaPanel /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("settings.privacy")} />
        <CardBody><PrivacyPanel /></CardBody>
      </Card>
    </div>
  );
}
