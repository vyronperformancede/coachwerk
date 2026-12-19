import { AppShell } from "@/components/layout/app-shell";
import { BrandStyle } from "@/components/brand/brand-style";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { SubscriptionBanner } from "@/components/billing/subscription-banner";
import { getProfile, isSuperAdmin, requireStaff } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadEntitlements, loadPlans } from "@/server/billing";
import { loadCoachNav } from "@/server/coach-nav";
import type { NavItem } from "@/components/layout/nav-config";
import { loadUnreadNotificationCount } from "@/server/notifications";
import { isAffiliate } from "@/server/admin-growth";
import { TargetedBanners } from "@/components/admin-growth/targeted-banners";
import { AdminViewBar } from "@/components/admin-view/view-as-bar";

export default async function CoachLayout({ children }: LayoutProps<"/app">) {
  const { user, membership, permissions } = await requireStaff();
  const [profile, unread, ent, notes, nav, plans] = await Promise.all([
    getProfile(),
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    loadEntitlements(membership.organizationId),
    loadUnreadNotificationCount(),
    loadCoachNav(),
    loadPlans(),
  ]);
  // Gesperrte Module (Tarif) und persönliche Reihenfolge kommen aus loadCoachNav.
  const items: NavItem[] = nav.map((i) => (i.href === "/app/nachrichten" && !i.locked ? { ...i, badge: unread } : i));
  // Tarif im Menü: aktiv/Testphase sichtbar; Upgrade, solange ein höherer Tarif existiert
  const currentSort = plans.find((p) => p.key === ent?.plan)?.sort;
  const running = ent ? ["active", "past_due"].includes(ent.status) : false;
  const higher = currentSort != null && plans.some((p) => p.sort > currentSort);
  const plan = ent?.planName
    ? { name: ent.planName, status: ent.status, upgrade: running && higher, href: permissions.has("billing.manage") && (!running || higher) ? "/app/einstellungen/abo#tarife" : undefined }
    : undefined;
  // Partner-Bereich nur für Personen mit zugeordnetem Gutscheincode
  if (await isAffiliate()) items.splice(Math.max(0, items.findIndex((i) => i.group === "footer")), 0, { href: "/app/partner", label: "nav.partnerArea", icon: "Handshake", group: "admin" });
  if (await isSuperAdmin()) items.push({ href: "/admin", label: "nav.admin", icon: "ShieldCheck" });
  return (
    <>
      <BrandStyle accent={membership.accentColor} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership.organizationName} notifications={{ href: "/app/benachrichtigungen", count: notes }} plan={plan}
        search="coach" tour={{ kind: "coach", auto: !(profile?.tours_seen ?? []).includes("coach") }}>
        <SystemNoticeGate>
          <AdminViewBar membership={membership} />
          <TargetedBanners orgId={membership.organizationId} />
          {ent && <SubscriptionBanner ent={ent} canManage={permissions.has("billing.manage")} />}
          {children}
        </SystemNoticeGate>
      </AppShell>
    </>
  );
}
