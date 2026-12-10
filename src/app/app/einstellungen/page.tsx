import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { NotificationAndAppSettings } from "@/components/pwa/app-settings";
import { createClient } from "@/lib/supabase/server";
import { getProfile, requireStaff } from "@/server/auth";
import { ConsentList } from "@/components/privacy/consent-list";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { MfaPanel, OrganizationForm, PrivacyPanel, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage({ searchParams }: PageProps<"/app/einstellungen">) {
  const sp = await searchParams;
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
      {sp.mfa === "admin" && <Alert tone="warning">{t("admin.mfaRequired")}</Alert>}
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
      {permissions.has("billing.manage") && (
        <Card>
          <CardHeader title={t("billing.title")} description={t("billing.subtitle")} action={<ButtonLink href="/app/einstellungen/abo" variant="secondary" size="sm">{t("billing.link")}</ButtonLink>} />
        </Card>
      )}
      {profile && <NotificationAndAppSettings userId={profile.id} />}
      <Card>
        <CardHeader title={t("settings.ai.title")} description={t("settings.ai.disabled")} />
        <CardBody><p className="text-xs text-fg-3">{t("settings.ai.scope")}</p></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("auth.mfa.title")} />
        <CardBody><MfaPanel /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("settings.privacy")} />
        <CardBody><PrivacyPanel /></CardBody>
      </Card>
      {profile && <Card><CardHeader title={t("settings.consents.title")} description={t("settings.consents.description")} /><CardBody><ConsentList userId={profile.id} /></CardBody></Card>}
    </div>
  );
}
