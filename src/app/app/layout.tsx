import { AppShell } from "@/components/layout/app-shell";
import { coachNav } from "@/components/layout/nav-config";
import { BrandStyle } from "@/components/brand/brand-style";
import { SubscriptionBanner } from "@/components/billing/subscription-banner";
import { getProfile, isSuperAdmin, requireStaff } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadEntitlements } from "@/server/billing";

export default async function CoachLayout({ children }: LayoutProps<"/app">) {
  const { user, membership, permissions } = await requireStaff();
  const [profile, unread, ent] = await Promise.all([
    getProfile(),
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    loadEntitlements(membership.organizationId),
  ]);
  const features = new Set(ent?.features ?? []);
  const items = coachNav
    .filter((i) => (!i.permission || permissions.has(i.permission)) && (!i.feature || features.has(i.feature)))
    .map((i) => (i.href === "/app/nachrichten" ? { ...i, badge: unread } : i));
  if (await isSuperAdmin()) items.push({ href: "/admin", label: "nav.admin", icon: "ShieldCheck" });
  return (
    <>
      <BrandStyle accent={membership.accentColor} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership.organizationName}>
        {ent && <SubscriptionBanner ent={ent} canManage={permissions.has("billing.manage")} />}
        {children}
      </AppShell>
    </>
  );
}
