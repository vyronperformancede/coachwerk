import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { NotificationAndAppSettings } from "@/components/pwa/app-settings";
import { getProfile, requireClient } from "@/server/auth";
import { loadMyReferral, loadOrgSlug } from "@/server/leads";
import { publicEnv } from "@/lib/env";
import { CopyLinkButton } from "@/components/leads/lead-forms";
import { ConsentList } from "@/components/privacy/consent-list";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { MfaPanel, PrivacyPanel, ProfileForm } from "@/app/app/einstellungen/forms";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function ClientSettingsPage() {
  const [profile, { clientId, membership }] = await Promise.all([getProfile(), requireClient()]);
  const { t } = await getT();
  const [code, orgSlug] = await Promise.all([loadMyReferral(clientId), loadOrgSlug(membership.organizationId)]);
  const personal = membership.kind === "personal";
  const referralUrl = code && orgSlug ? `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/bewerbung/${orgSlug}?ref=${code}` : null;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("settings.title")} />
      <Card><CardHeader title={t("settings.profile")} /><CardBody>
        <ProfileForm initial={{ full_name: profile?.full_name ?? "", locale: profile?.locale ?? "de", theme: profile?.theme ?? "dark", unit_system: profile?.unit_system ?? "metric" }} />
      </CardBody></Card>
      {profile?.account_type === "self" && profile.public_code && (
        <Card><CardHeader title={t("settings.publicCode.title")} description={t("settings.publicCode.description")} /><CardBody>
          <code className="text-lg font-semibold tracking-wider text-gold" data-testid="public-code">{profile.public_code}</code>
        </CardBody></Card>
      )}
      {profile?.account_type === "self" && (
        <Card><CardHeader title={t("marketplace.request.myCoaching")} action={<ButtonLink href="/kunde/coach-finden/anfrage" variant="secondary" size="sm">{t("anamnesis.open")}</ButtonLink>} /></Card>
      )}
      {referralUrl && (
        <Card><CardHeader title={t("leads.referrals.clientCardTitle")} description={t("leads.referrals.clientCardText")} /><CardBody className="flex flex-wrap items-center gap-2">
          <code className="break-all text-sm text-gold">{referralUrl}</code><CopyLinkButton url={referralUrl} />
        </CardBody></Card>
      )}
      {!personal && <Card><CardHeader title={t("anamnesis.title")} description={t("anamnesis.settingsText")} action={<ButtonLink href="/kunde/anamnese" variant="secondary" size="sm">{t("anamnesis.open")}</ButtonLink>} /></Card>}
      {profile && <NotificationAndAppSettings userId={profile.id} />}
      <Card><CardHeader title={t("auth.mfa.title")} /><CardBody><MfaPanel /></CardBody></Card>
      <Card><CardHeader title={t("settings.privacy")} /><CardBody><PrivacyPanel /></CardBody></Card>
      {profile && <Card><CardHeader title={t("settings.consents.title")} description={t("settings.consents.description")} /><CardBody><ConsentList userId={profile.id} /></CardBody></Card>}
    </div>
  );
}
