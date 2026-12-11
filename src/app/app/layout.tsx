import { AppShell } from "@/components/layout/app-shell";
import { BrandStyle } from "@/components/brand/brand-style";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { SubscriptionBanner } from "@/components/billing/subscription-banner";
import { getProfile, isSuperAdmin, requireStaff } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadEntitlements } from "@/server/billing";
import { loadCoachNav } from "@/server/coach-nav";
import type { NavItem } from "@/components/layout/nav-config";
import { loadUnreadNotificationCount } from "@/server/notifications";

export default async function CoachLayout({ children }: LayoutProps<"/app">) {
  const { user, membership, permissions } = await requireStaff();
  const [profile, unread, ent, notes, nav] = await Promise.all([
    getProfile(),
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    loadEntitlements(membership.organizationId),
    loadUnreadNotificationCount(),
    loadCoachNav(),
  ]);
  // Gesperrte Module (Tarif) und persönliche Reihenfolge kommen aus loadCoachNav.
  const items: NavItem[] = nav.map((i) => (i.href === "/app/nachrichten" && !i.locked ? { ...i, badge: unread } : i));
  if (await isSuperAdmin()) items.push({ href: "/admin", label: "nav.admin", icon: "ShieldCheck" });
  return (
    <>
      <BrandStyle accent={membership.accentColor} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership.organizationName} notifications={{ href: "/app/benachrichtigungen", count: notes }}>
        <SystemNoticeGate>
          {ent && <SubscriptionBanner ent={ent} canManage={permissions.has("billing.manage")} />}
          {children}
        </SystemNoticeGate>
      </AppShell>
    </>
  );
}
