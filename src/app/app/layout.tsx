import { AppShell } from "@/components/layout/app-shell";
import { coachNav } from "@/components/layout/nav-config";
import { BrandStyle } from "@/components/brand/brand-style";
import { getProfile, isSuperAdmin, requireStaff } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";

export default async function CoachLayout({ children }: LayoutProps<"/app">) {
  const { user, membership, permissions } = await requireStaff();
  const profile = await getProfile();
  const unread = permissions.has("messages.use") ? await loadUnreadTotal() : 0;
  const items = coachNav
    .filter((i) => !i.permission || permissions.has(i.permission))
    .map((i) => (i.href === "/app/nachrichten" ? { ...i, badge: unread } : i));
  if (await isSuperAdmin()) items.push({ href: "/admin", label: "nav.admin", icon: "ShieldCheck" });
  return (
    <>
      <BrandStyle accent={membership.accentColor} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership.organizationName}>
        {children}
      </AppShell>
    </>
  );
}
