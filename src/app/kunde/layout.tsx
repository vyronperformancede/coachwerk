import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { brand } from "@/config/brand";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadOrgFeatures } from "@/server/billing";

export default async function ClientLayout({ children }: LayoutProps<"/kunde">) {
  const user = await requireUser();
  const membership = await getActiveMembership("client");
  if (!membership && (await getActiveMembership("staff"))) redirect("/app");
  const profile = await getProfile();
  const [unread, features] = membership ? await Promise.all([loadUnreadTotal(), loadOrgFeatures(membership.organizationId)]) : [0, new Set<string>()];
  const items = clientNav.filter((i) => !i.feature || features.has(i.feature)).map((i) => (i.href === "/kunde/nachrichten" ? { ...i, badge: unread } : i));
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership?.organizationName ?? brand.productName} poweredBy>
        {children}
      </AppShell>
    </>
  );
}
