import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { clientNav } from "@/components/layout/nav-config";
import { brand } from "@/config/brand";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { BrandStyle } from "@/components/brand/brand-style";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadConsumerPlans, loadOrgFeatures } from "@/server/billing";
import { requiredPlanFor } from "@/lib/plan-features";
import type { NavItem } from "@/components/layout/nav-config";
import { loadUnreadNotificationCount } from "@/server/notifications";
import { ACTIVE_REQUEST, loadCoachFinderStatus, loadMyCoachRequest } from "@/server/marketplace";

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
  // Persönlicher Bereich: nicht enthaltene Funktionen bleiben sichtbar, aber gesperrt (Hinweis auf den kleinsten Nutzer-Tarif)
  const [consumerPlans, finder, request] = personal ? await Promise.all([loadConsumerPlans(), loadCoachFinderStatus(), loadMyCoachRequest()]) : [[], null, null];
  const requestActive = Boolean(request && ACTIVE_REQUEST.includes(request.status));
  const items = clientNav
    .filter((i) => (personal ? i.personal : !i.personalOnly))
    // „Coach finden“ erst, wenn genug freigegebene Coaches sichtbar sind (Konzept: ab 5)
    // (bei laufender Anfrage bleibt er erreichbar)
    .filter((i) => i.href !== "/kunde/coach-finden" || Boolean(finder?.available) || requestActive)
    .map((i): NavItem | null => {
      if (!i.feature || features.has(i.feature)) return i.href === "/kunde/nachrichten" ? { ...i, badge: unread } : i;
      const plan = personal ? requiredPlanFor(i.feature, consumerPlans) : null;
      return plan ? { ...i, bottom: false, locked: { feature: i.feature, planName: plan.name, canUpgrade: true, href: `/kunde/abo?funktion=${i.feature}` } } : null;
    })
    .filter((i): i is NavItem => i !== null);
  return (
    <>
      <BrandStyle accent={membership?.accentColor ?? null} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={personal ? brand.productName : (membership?.organizationName ?? brand.productName)} poweredBy notifications={membership ? { href: "/kunde/benachrichtigungen", count: notes } : undefined}>
        <SystemNoticeGate>{children}</SystemNoticeGate>
      </AppShell>
    </>
  );
}
