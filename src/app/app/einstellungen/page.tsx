import { NotInDemo } from "@/components/demo/not-in-demo";
import { getT } from "@/i18n/server";
import { NotificationAndAppSettings } from "@/components/pwa/app-settings";
import { AccountExtraCards } from "@/components/account-extra/account-cards";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { loadDeletionStatus } from "@/server/account-deletion";
import { isNativeAppRequest } from "@/server/native-app";
import { getProfile, requireStaff } from "@/server/auth";
import { ConsentList } from "@/components/privacy/consent-list";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { TourRestartButton } from "@/components/layout/tour-restart";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { loadCoachNav, loadDefaultCoachNav } from "@/server/coach-nav";
import { NavOrderForm, type NavOrderEntry } from "./nav-order-form";
import { loadEntitlements } from "@/server/billing";
import { aiStatus } from "@/server/ai";
import { OrgAiSettingsForm } from "@/components/ai/ai-settings-forms";
import { AiPlanActivateForm } from "@/components/ai/plan-draft";
import { OrgLabImportForm } from "@/components/health/lab-ai-forms";
import { Badge } from "@/components/ui/feedback";
import { MfaPanel, OnboardingFormSettings, OrganizationForm, PrivacyPanel, ProfileForm } from "./forms";
import { pageMetadata } from "@/lib/page-meta";
import { brand } from "@/config/brand";
import { PasskeyPanel } from "@/components/auth/passkey";
import { EmailChangePanel } from "@/components/account/email-change";
import { DevicesPanel } from "@/components/security/devices-panel";
import { DictationSettingsForm } from "@/components/dictation/dictation-settings-form";
import { loadDictationMode } from "@/server/dictation";
import { VoiceCheckinActivateForm } from "@/components/checkins/voice-checkin";
import { voiceCheckinOrgState } from "@/server/voice-checkin";

export const generateMetadata = () => pageMetadata("settings");

export default async function SettingsPage({ searchParams }: PageProps<"/app/einstellungen">) {
  const sp = await searchParams;
  const { user, membership, permissions } = await requireStaff();
  const profile = await getProfile();
  const { t } = await getT();
  const [nav, navDefaults] = await Promise.all([loadCoachNav(), loadDefaultCoachNav()]);
  const toEntry = (i: (typeof nav)[number]): NavOrderEntry => ({ href: i.href, label: i.label, icon: i.icon, locked: Boolean(i.locked), group: i.group });
  const supabase = await createClient();
  const passkeyEnabled = (await supabase.rpc("passkey_login_enabled")).data === true;
  const { data: org } = permissions.has("organization.manage")
    ? await supabase.from("organizations").select("name, legal_name, address_line1, postal_code, city, vat_id, accent_color").eq("id", membership.organizationId).single()
    : { data: null };
  const { data: onboardingForm } = org
    ? await supabase.from("onboarding_forms").select("enabled, ask_restrictions, intro").eq("organization_id", membership.organizationId).maybeSingle()
    : { data: null };
  // KI-Assistent: Aktivierung nur, wenn Anbieter eingerichtet und Funktion im Tarif (inkl. globalem Schalter) enthalten ist
  const ent = aiStatus().available ? await loadEntitlements(membership.organizationId) : null;
  const aiIncluded = Boolean(ent?.features.includes("ai_assistant"));
  const { data: aiSettings } = aiIncluded
    ? await supabase.from("organization_ai_settings").select("enabled").eq("organization_id", membership.organizationId).maybeSingle()
    : { data: null };
  const aiEnabled = Boolean(aiSettings?.enabled);
  // Laborbefunde per KI auslesen (eigener Schalter; nur sichtbar, wenn die Funktion freigeschaltet ist)
  const labAiIncluded = Boolean(ent?.features.includes("lab_ai"));
  const { data: labAiSettings } = labAiIncluded
    ? await supabase.from("organization_ai_settings").select("lab_import_enabled").eq("organization_id", membership.organizationId).maybeSingle()
    : { data: null };
  const labAiEnabled = Boolean(labAiSettings?.lab_import_enabled);
  // KI-Planentwurf aus der Anamnese (eigener Schalter; nur sichtbar, wenn die Funktion freigeschaltet ist)
  const planAiIncluded = Boolean(ent?.features.includes("ai_plan_draft"));
  const planAiEnabled = planAiIncluded
    ? Boolean((await supabase.from("organization_ai_settings").select("plan_draft_enabled").eq("organization_id", membership.organizationId).maybeSingle()).data?.plan_draft_enabled)
    : false;
  // Check-in per Sprache (eigener Schalter; nur sichtbar, wenn die Funktion im Tarif freigeschaltet ist)
  const voiceState = await voiceCheckinOrgState(membership.organizationId);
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
      <Card id="tour">
        <CardHeader title={t("workspace.tour.restartTitle")} description={t("workspace.tour.restartText")} action={<TourRestartButton home="/app" />} />
      </Card>
      <Card id="menue">
        <CardHeader title={t("settings.navOrder.title")} description={t("settings.navOrder.description")} />
        <CardBody><NavOrderForm items={nav.map(toEntry)} defaults={navDefaults.map(toEntry)} /></CardBody>
      </Card>
      {org && (
        <Card id="organisation">
          <CardHeader title={t("settings.organization")} />
          <CardBody><OrganizationForm initial={org} /></CardBody>
        </Card>
      )}
      {org && (
        <Card id="anamnese">
          <CardHeader title={t("anamnesis.settings.title")} description={t("anamnesis.settings.text")} />
          <CardBody><OnboardingFormSettings initial={onboardingForm ?? { enabled: true, ask_restrictions: true, intro: null }} /></CardBody>
        </Card>
      )}
      {permissions.has("billing.manage") && (
        <Card>
          <CardHeader title={t("billing.title")} description={t("billing.subtitle")} action={<ButtonLink href="/app/einstellungen/abo" variant="secondary" size="sm">{t("billing.link")}</ButtonLink>} />
        </Card>
      )}
      {profile && <NotificationAndAppSettings userId={profile.id} />}
      <AccountExtraCards />
      {aiIncluded ? (
        <Card id="ki-assistent">
          <CardHeader title={t("settings.ai.title")} description={t("ai.settings.description")}
            action={<Badge tone={aiEnabled ? "success" : undefined}>{aiEnabled ? t("ai.settings.statusOn") : t("ai.settings.statusOff")}</Badge>} />
          <CardBody className="space-y-3">
            <p className="text-sm text-fg-2">{t("ai.settings.notes")}</p>
            {ent && (
              <p className="text-xs text-fg-3">
                {ent.unlimitedAiRequests ? t("ai.settings.usageUnlimited", { used: ent.usage.aiRequestsMonth })
                  : t("ai.settings.usage", { used: ent.usage.aiRequestsMonth, limit: ent.aiRequestsMonth ?? 0 })}
              </p>
            )}
            {permissions.has("organization.manage") && <OrgAiSettingsForm enabled={aiEnabled} />}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title={t("settings.ai.title")} description={t("settings.ai.disabled")} />
          <CardBody><p className="text-xs text-fg-3">{t("settings.ai.scope")}</p></CardBody>
        </Card>
      )}
      {planAiIncluded && (
        <Card id="ki-planentwurf">
          <CardHeader title={t("aiPlan.title")} description={t("aiPlan.activate.settingsText")}
            action={<Badge tone={planAiEnabled ? "success" : undefined}>{planAiEnabled ? t("ai.settings.statusOn") : t("ai.settings.statusOff")}</Badge>} />
          <CardBody className="space-y-3">
            <p className="text-sm text-fg-2">{t("aiPlan.activate.notes")}</p>
            {permissions.has("organization.manage") && <AiPlanActivateForm enabled={planAiEnabled} />}
          </CardBody>
        </Card>
      )}
      {voiceState !== "off" && (
        <Card id="sprach-check-in">
          <CardHeader title={t("voiceCheckin.settings.title")} description={t("voiceCheckin.settings.text")}
            action={<Badge tone={voiceState === "ready" ? "success" : undefined}>{voiceState === "ready" ? t("ai.settings.statusOn") : t("ai.settings.statusOff")}</Badge>} />
          <CardBody className="space-y-3">
            <p className="text-sm text-fg-2">{t("voiceCheckin.settings.notes")}</p>
            {voiceState === "trial" ? <Alert tone="info">{t("voiceCheckin.settings.trial")}</Alert>
              : permissions.has("organization.manage") && <VoiceCheckinActivateForm enabled={voiceState === "ready"} />}
          </CardBody>
        </Card>
      )}
      {labAiIncluded && (
        <Card id="ki-laborbefunde">
          <CardHeader title={t("health.ai.settingsTitle")} description={t("health.ai.settingsDescription")}
            action={<Badge tone={labAiEnabled ? "success" : undefined}>{labAiEnabled ? t("ai.settings.statusOn") : t("ai.settings.statusOff")}</Badge>} />
          <CardBody className="space-y-3">
            <p className="text-sm text-fg-2">{t("health.ai.settingsNotes")}</p>
            {permissions.has("organization.manage") && <OrgLabImportForm enabled={labAiEnabled} />}
          </CardBody>
        </Card>
      )}
      {org && (
        <Card id="diktat">
          <CardHeader title={t("bizTools.dictation.settingsTitle")} description={t("bizTools.dictation.settingsText")} />
          <CardBody><DictationSettingsForm mode={await loadDictationMode(membership.organizationId)} /></CardBody>
        </Card>
      )}
      <Card id="email">
        <CardHeader title={t("accountExtra.emailChange.title")} description={t("accountExtra.emailChange.text", { product: brand.productName })} />
        <CardBody><NotInDemo><EmailChangePanel current={user.email ?? ""} pending={user.new_email ?? null} from="/app/einstellungen" status={typeof sp.email === "string" ? sp.email : undefined} /></NotInDemo></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("auth.mfa.title")} />
        <CardBody><NotInDemo><MfaPanel /></NotInDemo></CardBody>
      </Card>
      {passkeyEnabled && (
        <Card id="passkeys">
          <CardHeader title={t("auth.passkey.title")} />
          <CardBody><NotInDemo><PasskeyPanel /></NotInDemo></CardBody>
        </Card>
      )}
      <Card id="geraete">
        <CardHeader title={t("sAll.devices.title")} description={t("sAll.devices.text")} />
        <CardBody><DevicesPanel /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("settings.privacy")} />
        <CardBody id="konto-loeschen"><PrivacyPanel deletion={{ blocks: (await loadDeletionStatus(createServiceClient(), user.id)).blocks, inApp: await isNativeAppRequest() }} /></CardBody>
      </Card>
      {profile && <Card><CardHeader title={t("settings.consents.title")} description={t("settings.consents.description")} /><CardBody><ConsentList userId={profile.id} /></CardBody></Card>}
    </div>
  );
}
