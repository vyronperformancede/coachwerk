import { AppShell } from "@/components/layout/app-shell";
import type { NavItem } from "@/components/layout/nav-config";
import { getT } from "@/i18n/server";
import { getProfile, requireSuperAdmin } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("superAdmin", { robots: { index: false, follow: false } });

const adminNav: NavItem[] = [
  { href: "/admin", label: "nav.admin", icon: "ShieldCheck" },
  { href: "/admin/umsatz", label: "adminInsights.nav.revenue", icon: "TrendingUp" },
  { href: "/admin/aufgaben", label: "adminInsights.nav.actions", icon: "ListTodo" },
  { href: "/admin/trichter", label: "adminInsights.nav.funnel", icon: "UserPlus" },
  { href: "/admin/kosten", label: "adminInsights.nav.costs", icon: "Wallet" },
  { href: "/admin/nutzung", label: "adminInsights.nav.usage", icon: "Activity" },
  { href: "/admin/funktions-pfade", label: "adminOps.nav.paths", icon: "Route" },
  { href: "/admin/coach-gesundheit", label: "adminOps.nav.health", icon: "HeartPulse" },
  { href: "/admin/organisationen", label: "admin.nav.orgs", icon: "Building2" },
  { href: "/admin/benutzer", label: "admin.nav.users", icon: "UsersRound" },
  { href: "/admin/tarif-ansicht", label: "adminOps.nav.view", icon: "Eye" },
  { href: "/admin/tarife", label: "nav.adminPlans", icon: "CreditCard" },
  { href: "/admin/gutscheine", label: "promo.admin.nav", icon: "TicketPercent" },
  { href: "/admin/partner", label: "adminGrowth.nav.partner", icon: "Handshake" },
  { href: "/admin/rueckgewinnung", label: "adminGrowth.nav.winback", icon: "Undo2" },
  { href: "/admin/newsletter", label: "accountExtra.newsletter.admin.title", icon: "Newspaper" },
  { href: "/admin/ab-tests", label: "adminGrowth.nav.ab", icon: "FlaskConical" },
  { href: "/admin/wuensche", label: "adminGrowth.nav.wishes", icon: "Sparkles" },
  { href: "/admin/steckbriefe", label: "admin.nav.listings", icon: "IdCard" },
  { href: "/admin/bewertungen", label: "admin.nav.reviews", icon: "Star" },
  { href: "/admin/demo", label: "demo.admin.nav", icon: "Link2" },
  { href: "/admin/system", label: "admin.nav.system", icon: "Settings" },
  { href: "/admin/protokoll", label: "admin.nav.logs", icon: "ScrollText" },
  { href: "/admin/datenschutz", label: "admin.nav.privacy", icon: "Lock" },
  { href: "/admin/kontakt", label: "admin.nav.contact", icon: "MessageCircle" },
  { href: "/admin/support", label: "admin.nav.support", icon: "LifeBuoy" },
  { href: "/sicherheit", label: "settings.security", icon: "KeyRound" },
  { href: "/admin/ansicht", label: "adminOps.nav.viewAs", icon: "Repeat" },
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireSuperAdmin();
  const profile = await getProfile();
  const { t } = await getT();
  return (
    <AppShell items={adminNav} userName={profile?.full_name || user.email || ""} orgName={t("admin.title")}>
      {children}
    </AppShell>
  );
}
