import "server-only";
import { cache } from "react";
import { bySection, clientNav, clientNavGroups, groupOrderFrom, type NavItem } from "@/components/layout/nav-config";
import { requiredPlanFor } from "@/lib/plan-features";
import { applyNavOrder } from "@/lib/nav-order";
import { getActiveMembership, getProfile } from "@/server/auth";
import { loadConsumerPlans, loadOrgFeatures } from "@/server/billing";
import { loadEnabledFlags } from "@/server/flags";

/**
 * Menüpunkte der Kunden-App in Standardreihenfolge: Klienten sehen die Coach-Punkte, Selbst-Tracker nur persönliche.
 * Im persönlichen Bereich bleiben nicht enthaltene Funktionen sichtbar, aber gesperrt (Hinweis auf den kleinsten Tarif).
 * Zugriff bleibt per requireFeature/RLS geregelt – das Menü ist nur Darstellung.
 */
export const loadDefaultClientNav = cache(async (): Promise<NavItem[]> => {
  const membership = await getActiveMembership("client");
  if (!membership) return [];
  const personal = membership.kind === "personal";
  const [features, flags, consumerPlans] = await Promise.all([
    loadOrgFeatures(membership.organizationId), loadEnabledFlags(), personal ? loadConsumerPlans() : Promise.resolve([]),
  ]);
  return clientNav
    .filter((i) => (personal ? i.personal : !i.personalOnly))
    .filter((i) => !i.flag || flags.has(i.flag))
    .map((i): NavItem | null => {
      if (!i.feature || features.has(i.feature)) return i;
      const plan = personal ? requiredPlanFor(i.feature, consumerPlans) : null;
      return plan ? { ...i, bottom: false, locked: { feature: i.feature, planName: plan.name, canUpgrade: true, href: `/kunde/abo?funktion=${i.feature}` } } : null;
    })
    .filter((i): i is NavItem => i !== null);
});

/** Wie loadDefaultClientNav, mit persönlicher Reihenfolge (Punkte innerhalb ihres Abschnitts, Gruppen als Ganzes). */
export const loadClientNav = cache(async (): Promise<NavItem[]> => {
  const [profile, items] = await Promise.all([getProfile(), loadDefaultClientNav()]);
  const order = profile?.client_nav_order;
  return bySection(applyNavOrder(items, order), groupOrderFrom(order, "client"));
});

export { clientNavGroups };
