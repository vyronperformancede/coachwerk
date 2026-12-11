import { AppShell } from "@/components/layout/app-shell";
import { coachNav } from "@/components/layout/nav-config";
import { BrandStyle } from "@/components/brand/brand-style";
import { SystemNoticeGate } from "@/components/layout/system-notice";
import { SubscriptionBanner } from "@/components/billing/subscription-banner";
import { getProfile, isSuperAdmin, requireStaff } from "@/server/auth";
import { loadUnreadTotal } from "@/server/messaging";
import { loadEntitlements, loadPlans } from "@/server/billing";
import { requiredPlanFor } from "@/lib/plan-features";
import type { NavItem } from "@/components/layout/nav-config";
import { loadUnreadNotificationCount } from "@/server/notifications";

export default async function CoachLayout({ children }: LayoutProps<"/app">) {
  const { user, membership, permissions } = await requireStaff();
  const [profile, unread, ent, notes, plans] = await Promise.all([
    getProfile(),
    permissions.has("messages.use") ? loadUnreadTotal() : Promise.resolve(0),
    loadEntitlements(membership.organizationId),
    loadUnreadNotificationCount(),
    loadPlans(),
  ]);
  const features = new Set(ent?.features ?? []);
  const canUpgrade = permissions.has("billing.manage");
  // Nicht enthaltene Module bleiben sichtbar (gesperrt, mit Tarifhinweis), sofern ein Tarif sie enthält.
  // Ohne Berechtigung bleibt der Menüpunkt wie bisher ausgeblendet.
  const items = coachNav
    .filter((i) => !i.permission || permissions.has(i.permission))
    .flatMap((i): NavItem[] => {
      if (!i.feature || features.has(i.feature)) return [i.href === "/app/nachrichten" ? { ...i, badge: unread } : i];
      const plan = requiredPlanFor(i.feature, plans);
      return plan ? [{ ...i, locked: { feature: i.feature, planName: plan.name, canUpgrade } }] : [];
    });
  // Tarif im Menü: aktiv/Testphase sichtbar; Upgrade, solange ein höherer öffentlicher Tarif existiert
  const currentSort = plans.find((p) => p.key === ent?.plan)?.sort;
  const running = ent ? ["active", "past_due"].includes(ent.status) : false;
  const higher = currentSort != null && plans.some((p) => p.sort > currentSort);
  const plan = ent?.planName
    ? { name: ent.planName, status: ent.status, upgrade: running && higher, href: canUpgrade && (!running || higher) ? "/app/einstellungen/abo#tarife" : undefined }
    : undefined;
  if (await isSuperAdmin()) items.push({ href: "/admin", label: "nav.admin", icon: "ShieldCheck" });
  return (
    <>
      <BrandStyle accent={membership.accentColor} />
      <AppShell items={items} userName={profile?.full_name || user.email || ""} orgName={membership.organizationName} notifications={{ href: "/app/benachrichtigungen", count: notes }} plan={plan}>
        <SystemNoticeGate>
          {ent && <SubscriptionBanner ent={ent} canManage={permissions.has("billing.manage")} />}
          {children}
        </SystemNoticeGate>
      </AppShell>
    </>
  );
}
