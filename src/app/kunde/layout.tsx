import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { brand } from "@/config/brand";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadOrgFeatures } from "@/server/billing";
import { loadUnreadNotificationCount } from "@/server/notifications";

export default async function ClientLayout({ children }: LayoutProps<"/kunde">) {
  const user = await requireUser();
  const membership = await getActiveMembership("client");
  if (!membership && (await getActiveMembership("staff"))) redirect("/app");
  const profile = await getProfile();
  // Selbst-Tracker ohne persönlichen Bereich (z. B. Bestätigungslink mit anderem Ziel): Bereich anlegen lassen
  if (!membership && profile?.account_type === "self") redirect("/onboarding");
  const personal = membership?.kind === "personal";
  const [unread, features, notes] = membership
    ? await Promise.all([loadUnreadTotal(), loadOrgFeatures(membership.organizationId), loadUnreadNotificationCount()])
    : [0, new Set<string>(), 0];
  const items = clientNav.filter((i) => (!personal || i.personal) && (!i.feature || features.has(i.feature))).map((i) => (i.href === "/kunde/nachrichten" ? { ...i, badge: unread } : i));
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={personal ? brand.productName : (membership?.organizationName ?? brand.productName)} poweredBy notifications={membership ? { href: "/kunde/benachrichtigungen", count: notes } : undefined}>
        <SystemNoticeGate>{children}</SystemNoticeGate>
      </AppShell>
    </>
  );
}
