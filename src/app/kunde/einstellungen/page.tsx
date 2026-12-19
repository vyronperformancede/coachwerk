import { NotInDemo } from "@/components/demo/not-in-demo";
import { getT } from "@/i18n/server";
import { NotificationAndAppSettings } from "@/components/pwa/app-settings";
import { AccountExtraCards } from "@/components/account-extra/account-cards";
import { getProfile, requireClient } from "@/server/auth";
import { loadMyReferral, loadOrgSlug } from "@/server/leads";
import { publicEnv } from "@/lib/env";
import { CopyLinkButton } from "@/components/leads/lead-forms";
import { ConsentList } from "@/components/privacy/consent-list";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { loadDeletionStatus } from "@/server/account-deletion";
import { loadOrgFeatures } from "@/server/billing";
import { aiStatus } from "@/server/ai";
import { AiConsentForm } from "@/components/ai/ai-settings-forms";
import { AiPlanConsentForm } from "@/components/ai/plan-draft";
import { aiPlanOfferedToMe } from "@/server/ai-plan";
import { ChatReplyConsentForm } from "@/components/messages/chat-reply-forms";
import { chatReplyConsentOffer } from "@/server/chat-reply";
import { VoiceCheckinConsentForm } from "@/components/checkins/voice-checkin";
import { voiceCheckinOffer } from "@/server/voice-checkin";
import { MfaPanel, PrivacyPanel, ProfileForm } from "@/app/app/einstellungen/forms";
import { pageMetadata } from "@/lib/page-meta";
import { brand } from "@/config/brand";
import { PasskeyPanel } from "@/components/auth/passkey";
import { EmailChangePanel } from "@/components/account/email-change";
import { DevicesPanel } from "@/components/security/devices-panel";
import { AppLockSettings } from "@/components/security/app-lock-settings";
import { loadHostBranding } from "@/server/app-branding";
import { AvatarEditor } from "@/components/clients/avatar-editor";
import { signAvatar } from "@/server/avatars";
import { TourRestartButton } from "@/components/layout/tour-restart";
import { NavOrderForm, type NavOrderEntry } from "@/app/app/einstellungen/nav-order-form";
import { loadClientNav, loadDefaultClientNav } from "@/server/client-nav";
import { BirthdayForm } from "@/components/loyalty/birthday-form";
import { isNativeAppRequest } from "@/server/native-app";

export const generateMetadata = () => pageMetadata("settings");

export default async function ClientSettingsPage({ searchParams }: PageProps<"/kunde/einstellungen">) {
  const sp = await searchParams;
  const [profile, { clientId, membership, firstName, lastName, avatarFileId, user }] = await Promise.all([getProfile(), requireClient()]);
  const { t } = await getT();
  const [code, orgSlug] = await Promise.all([loadMyReferral(clientId), loadOrgSlug(membership.organizationId)]);
  const personal = membership.kind === "personal";
  // KI-Einwilligung nur anbieten, wenn der Coach den Assistenten nutzt (Tarif + Aktivierung)
  const supabase = await createClient();
  const passkeyEnabled = (await supabase.rpc("passkey_login_enabled")).data === true && !(await loadHostBranding()); // Coach-Domain: Passkeys sind an a-i-1.de gebunden
  const aiOffered = !personal && aiStatus().available && (await loadOrgFeatures(membership.organizationId)).has("ai_assistant")
    && Boolean((await supabase.from("organization_ai_settings").select("enabled").eq("organization_id", membership.organizationId).maybeSingle()).data?.enabled);
  const aiConsented = aiOffered && profile ? Boolean((await supabase.from("consent_records").select("id, consent_documents!inner(kind)")
    .eq("user_id", profile.id).eq("consent_documents.kind", "ai_processing").eq("granted", true).is("withdrawn_at", null).limit(1)).data?.length) : false;
  // KI-Planentwurf: Einwilligung nur anbieten, wenn der Coach die Funktion nutzt
  const aiPlanOffered = !personal && await aiPlanOfferedToMe(membership.organizationId);
  const aiPlanConsented = aiPlanOffered && profile ? Boolean((await supabase.from("consent_records").select("id, consent_documents!inner(kind)")
    .eq("user_id", profile.id).eq("consent_documents.kind", "ai_plan_draft").eq("granted", true).is("withdrawn_at", null).limit(1)).data?.length) : false;
  const chatAi = personal ? { offered: false, consent: false } : await chatReplyConsentOffer(membership.organizationId);
  const voiceAi = personal ? { offered: false, consent: false } : await voiceCheckinOffer(membership.organizationId);
  const [avatarSrc, nav, navDefaults, inApp] = await Promise.all([signAvatar(avatarFileId), loadClientNav(), loadDefaultClientNav(), isNativeAppRequest()]);
  const toEntry = (i: (typeof nav)[number]): NavOrderEntry => ({ href: i.href, label: i.label, icon: i.icon, locked: Boolean(i.locked), group: i.group });
  const birthDate = personal ? null : (await supabase.from("clients").select("birth_date").eq("id", clientId).maybeSingle()).data?.birth_date ?? null;
  const referralUrl = code && orgSlug ? `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/bewerbung/${orgSlug}?ref=${code}` : null;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("settings.title")} />
      <Card><CardHeader title={t("workspace.avatar.title")} /><CardBody>
        <AvatarEditor clientId={clientId} name={profile?.full_name || `${firstName} ${lastName ?? ""}`.trim()} src={avatarSrc} self />
      </CardBody></Card>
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
      {!personal && (
        <Card><CardHeader title={t("loyalty.birthday.title")} description={t("loyalty.birthday.text")} /><CardBody>
          <BirthdayForm value={birthDate} />
        </CardBody></Card>
      )}
      {!personal && <Card><CardHeader title={t("anamnesis.title")} description={t("anamnesis.settingsText")} action={<ButtonLink href="/kunde/anamnese" variant="secondary" size="sm">{t("anamnesis.open")}</ButtonLink>} /></Card>}
      {aiOffered && (
        <Card id="ki-einwilligung"><CardHeader title={t("ai.consent.title")} description={t("ai.consent.text")} /><CardBody>
          {aiConsented ? <p className="text-sm text-fg-2">{t("ai.consent.granted")}</p> : <AiConsentForm />}
        </CardBody></Card>
      )}
      {aiPlanOffered && (
        <Card id="ki-planentwurf"><CardHeader title={t("aiPlan.consent.title")} description={t("aiPlan.consent.text")} /><CardBody>
          {aiPlanConsented ? <p className="text-sm text-fg-2">{t("aiPlan.consent.granted")}</p> : <AiPlanConsentForm />}
        </CardBody></Card>
      )}
      {voiceAi.offered && (
        <Card id="sprach-check-in"><CardHeader title={t("voiceCheckin.consent.title")} description={t("voiceCheckin.consent.text")} /><CardBody>
          {voiceAi.consent ? <p className="text-sm text-fg-2">{t("voiceCheckin.consent.granted")}</p> : <VoiceCheckinConsentForm />}
        </CardBody></Card>
      )}
      {chatAi.offered && (
        <Card id="ki-chat-einwilligung"><CardHeader title={t("chatReply.consent.title")} description={t("chatReply.consent.text")} /><CardBody>
          {chatAi.consent ? <p className="text-sm text-fg-2">{t("chatReply.consent.granted")}</p> : <ChatReplyConsentForm />}
        </CardBody></Card>
      )}
      {profile && <NotificationAndAppSettings userId={profile.id} />}
      <AccountExtraCards />
      <Card id="menue"><CardHeader title={t("settings.navOrder.title")} description={t("settings.navOrder.description")} />
        <CardBody><NavOrderForm scope="client" items={nav.map(toEntry)} defaults={navDefaults.map(toEntry)} /></CardBody></Card>
      <Card><CardHeader title={t("workspace.tour.restartTitle")} description={t("workspace.tour.restartText")} action={<TourRestartButton home="/kunde" />} /></Card>
      <Card id="email"><CardHeader title={t("accountExtra.emailChange.title")} description={t("accountExtra.emailChange.text", { product: brand.productName })} /><CardBody><NotInDemo><EmailChangePanel current={user.email ?? ""} pending={user.new_email ?? null} from="/kunde/einstellungen" status={typeof sp.email === "string" ? sp.email : undefined} /></NotInDemo></CardBody></Card>
      <Card><CardHeader title={t("auth.mfa.title")} /><CardBody><NotInDemo><MfaPanel /></NotInDemo></CardBody></Card>
      {passkeyEnabled && <Card id="app-sperre"><CardHeader title={t("everyday.lock.title")} /><CardBody><AppLockSettings userId={user.id} /></CardBody></Card>}
      {passkeyEnabled && <Card id="passkeys"><CardHeader title={t("auth.passkey.title")} /><CardBody><NotInDemo><PasskeyPanel /></NotInDemo></CardBody></Card>}
      {inApp && <Card id="apple-health"><CardHeader title={t("healthSync.settingsCard.title")} description={t("healthSync.settingsCard.text")} action={<ButtonLink href="/kunde/apple-health" variant="secondary" size="sm">{t("healthSync.settingsCard.open")}</ButtonLink>} /></Card>}
      <Card id="geraete"><CardHeader title={t("sAll.devices.title")} description={t("sAll.devices.text")} /><CardBody><DevicesPanel /></CardBody></Card>
      <Card><CardHeader title={t("settings.privacy")} /><CardBody id="konto-loeschen"><PrivacyPanel deletion={{ blocks: (await loadDeletionStatus(createServiceClient(), user.id)).blocks, inApp: inApp }} /></CardBody></Card>
      {profile && <Card><CardHeader title={t("settings.consents.title")} description={t("settings.consents.description")} /><CardBody><ConsentList userId={profile.id} /></CardBody></Card>}
    </div>
  );
}
