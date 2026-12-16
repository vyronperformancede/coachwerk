import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { loadEnabledFlags } from "@/server/flags";
import { brand } from "@/config/brand";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadConsumerPlans, loadOrgFeatures } from "@/server/billing";
import { requiredPlanFor } from "@/lib/plan-features";
import type { NavItem } from "@/components/layout/nav-config";
import { loadUnreadNotificationCount } from "@/server/notifications";
import { signAvatar } from "@/server/avatars";
import { createClient } from "@/lib/supabase/server";
import { loadMyCoachRequest } from "@/server/marketplace";
import { brandedMetadata, loadAppBranding } from "@/server/app-branding";
import type { Metadata } from "next";

/** Kunden eines Coaches mit Business-Branding: Tab-Titel, Startbildschirm-Name und -Icon des Coaches. */
export async function generateMetadata(): Promise<Metadata> {
  const membership = await getActiveMembership("client").catch(() => null);
  if (!membership || membership.kind === "personal") return {};
  const b = await loadAppBranding(membership.organizationId);
  return b ? brandedMetadata(b) : {};
}

export default async function ClientLayout({ children }: LayoutProps<"/kunde">) {
  const user = await requireUser();
  const membership = await getActiveMembership("client");
  if (!membership && (await getActiveMembership("staff"))) redirect("/app");
  const profile = await getProfile();
  // Selbst-Tracker ohne persönlichen Bereich (z. B. Bestätigungslink mit anderem Ziel): Bereich anlegen lassen
  if (!membership && profile?.account_type === "self") redirect("/onboarding");
  const personal = membership?.kind === "personal";
  // Selbst-Tracker ohne Coach: Coach-Seiten (nicht „personal“ im Menü) auch per Direktaufruf nicht anzeigen
  if (personal) {
    const path = (await headers()).get("x-pathname") ?? "";
    if (isCoachOnlyClientPath(path)) redirect("/kunde");
  }
  const [unread, features, notes] = membership
    ? await Promise.all([loadUnreadTotal(), loadOrgFeatures(membership.organizationId), loadUnreadNotificationCount()])
    : [0, new Set<string>(), 0];
  // Persönlicher Bereich: nicht enthaltene Funktionen bleiben sichtbar, aber gesperrt (Hinweis auf den kleinsten Nutzer-Tarif)
  const selfAccount = profile?.account_type === "self";
  const [consumerPlans, request] = personal
    ? await Promise.all([loadConsumerPlans(), loadMyCoachRequest()])
    : [[], selfAccount && membership ? await loadMyCoachRequest() : null];
  const [flags, branding] = await Promise.all([loadEnabledFlags(), membership && !personal ? loadAppBranding(membership.organizationId) : null]);
  // Eigenes Profilbild (Kundenakte im aktiven Bereich)
  const avatarSrc = membership
    ? await signAvatar((await (await createClient()).from("clients").select("avatar_file_id").eq("organization_id", membership.organizationId).eq("user_id", user.id).maybeSingle()).data?.avatar_file_id)
    : null;
  const tourKind = personal ? "self" : "client";
  // Über „Coach finden“ übernommen, Daten noch nicht ausgewählt: Hinweis im Coach-Bereich
  const importPending = !personal && request?.status === "linked" && request.organizationId === membership?.organizationId && !request.importedAt;
  const { t } = importPending ? await getT() : { t: null };
  const items = clientNav
    .filter((i) => (personal ? i.personal : !i.personalOnly))
    .filter((i) => !i.flag || flags.has(i.flag))
    .map((i): NavItem | null => {
      if (!i.feature || features.has(i.feature)) return i.href === "/kunde/nachrichten" ? { ...i, badge: unread } : i;
      const plan = personal ? requiredPlanFor(i.feature, consumerPlans) : null;
      return plan ? { ...i, bottom: false, locked: { feature: i.feature, planName: plan.name, canUpgrade: true, href: `/kunde/abo?funktion=${i.feature}` } } : null;
    })
    .filter((i): i is NavItem => i !== null);
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={personal ? brand.productName : (membership?.organizationName ?? brand.productName)} poweredBy
        customBrand={branding ? { name: branding.appName, logoSrc: branding.logoUrl } : undefined} notifications={membership ? { href: "/kunde/benachrichtigungen", count: notes } : undefined}
        avatarSrc={avatarSrc} search={membership ? "client" : undefined}
        tour={membership ? { kind: tourKind, auto: !(profile?.tours_seen ?? []).includes(tourKind) } : undefined}>
        <SystemNoticeGate>
          {importPending && t && request && (
            <Alert className="mb-4">
              {t("marketplace.request.importBanner", { coach: request.coachName })}{" "}
              <Link href="/kunde/coach-finden/anfrage" className="font-medium text-gold hover:underline">{t("marketplace.request.toImport")}</Link>
            </Alert>
          )}
          {children}
        </SystemNoticeGate>
      </AppShell>
    </>
  );
}

/** Kunden-App-Pfade, die nur mit Coach Sinn ergeben (Menüpunkte ohne „personal“, inkl. Unterseiten). */
function isCoachOnlyClientPath(path: string): boolean {
  return clientNav.some((i) => !i.personal && i.href !== "/kunde" && (path === i.href || path.startsWith(`${i.href}/`)));
}
