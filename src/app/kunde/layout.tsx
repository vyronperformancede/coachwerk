import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { loadClientNav } from "@/server/client-nav";
import { brand } from "@/config/brand";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadUnreadNotificationCount } from "@/server/notifications";
import { signAvatar } from "@/server/avatars";
import { createClient } from "@/lib/supabase/server";
import { loadMyCoachRequest } from "@/server/marketplace";
import { brandedMetadata, loadAppBranding } from "@/server/app-branding";
import { AppLock } from "@/components/security/app-lock";
import { HealthAutoSync } from "@/components/native/health-auto-sync";
import { WidgetFeed } from "@/components/native/widget-feed";
import { isAffiliate } from "@/server/admin-growth";
import { TargetedBanners } from "@/components/admin-growth/targeted-banners";
import { AdminViewBar } from "@/components/admin-view/view-as-bar";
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
  const [unread, notes, nav] = membership
    ? await Promise.all([loadUnreadTotal(), loadUnreadNotificationCount(), loadClientNav()])
    : [0, 0, []];
  const selfAccount = profile?.account_type === "self";
  const request = personal || (selfAccount && membership) ? await loadMyCoachRequest() : null;
  const branding = membership && !personal ? await loadAppBranding(membership.organizationId) : null;
  // Eigenes Profilbild (Kundenakte im aktiven Bereich)
  const avatarSrc = membership
    ? await signAvatar((await (await createClient()).from("clients").select("avatar_file_id").eq("organization_id", membership.organizationId).eq("user_id", user.id).maybeSingle()).data?.avatar_file_id)
    : null;
  const tourKind = personal ? "self" : "client";
  // Über „Coach finden“ übernommen, Daten noch nicht ausgewählt: Hinweis im Coach-Bereich
  const importPending = !personal && request?.status === "linked" && request.organizationId === membership?.organizationId && !request.importedAt;
  const { t } = importPending ? await getT() : { t: null };
  // Menü: Gruppen, Sperren und persönliche Reihenfolge aus loadClientNav; Zähler für ungelesene Nachrichten
  const items = nav.map((i) => (i.href === "/kunde/nachrichten" && !i.locked ? { ...i, badge: unread } : i));
  // Partner-Bereich nur für Personen mit zugeordnetem Gutscheincode
  if (membership && (await isAffiliate())) items.splice(Math.max(0, items.findIndex((i) => i.group === "footer")), 0, { href: "/kunde/partner", label: "nav.partnerArea", icon: "Handshake", group: "account", personal: true });
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      {membership && <AppLock userId={user.id} />}
      {membership && <><HealthAutoSync /><WidgetFeed /></>}
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={personal ? brand.productName : (membership?.organizationName ?? brand.productName)} poweredBy
        customBrand={branding ? { name: branding.appName, logoSrc: branding.logoUrl } : undefined} notifications={membership ? { href: "/kunde/benachrichtigungen", count: notes } : undefined}
        avatarSrc={avatarSrc} search={membership ? "client" : undefined}
        tour={membership ? { kind: tourKind, auto: !(profile?.tours_seen ?? []).includes(tourKind) } : undefined}>
        <SystemNoticeGate>
          <AdminViewBar membership={membership} />
          {membership && <TargetedBanners orgId={membership.organizationId} />}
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
