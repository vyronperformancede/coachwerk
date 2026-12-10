import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { brand } from "@/config/brand";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";

export default async function ClientLayout({ children }: LayoutProps<"/kunde">) {
  const user = await requireUser();
  const membership = await getActiveMembership("client");
  if (!membership && (await getActiveMembership("staff"))) redirect("/app");
  const profile = await getProfile();
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      <AppShell items={clientNav} userName={profile?.full_name || user.email || ""} orgName={membership?.organizationName ?? brand.productName} poweredBy>
        {children}
      </AppShell>
    </>
  );
}
