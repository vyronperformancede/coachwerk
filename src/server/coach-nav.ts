import "server-only";
import { cache } from "react";
import { bySection, coachNav, groupOrderFrom, type NavItem } from "@/components/layout/nav-config";
import { requiredPlanFor } from "@/lib/plan-features";
import { applyNavOrder } from "@/lib/nav-order";
import { getProfile, requireStaff } from "@/server/auth";
import { loadEntitlements, loadPlans } from "@/server/billing";
import { loadEnabledFlags } from "@/server/flags";

/**
 * Menüpunkte des Coach-Portals für die angemeldete Person: Berechtigungen filtern, nicht im Tarif enthaltene
 * Module als gesperrt markieren (sofern ein Tarif sie enthält) und die persönliche Reihenfolge anwenden.
 * Die Reihenfolge ändert nur die Darstellung – Zugriff bleibt per requireFeature/RLS geregelt.
 */
export const loadCoachNav = cache(async (): Promise<NavItem[]> => {
  const [profile, items] = await Promise.all([getProfile(), loadDefaultCoachNav()]);
  // Reihenfolge gilt innerhalb der Abschnitte (Hauptpunkte, Gruppen, unten)
  return bySection(applyNavOrder(items, profile?.nav_order), groupOrderFrom(profile?.nav_order));
});

/** Wie loadCoachNav, aber in Standardreihenfolge (für „Standard wiederherstellen“). */
export const loadDefaultCoachNav = cache(async (): Promise<NavItem[]> => {
  const { membership, permissions } = await requireStaff();
  const [ent, plans, flags] = await Promise.all([loadEntitlements(membership.organizationId), loadPlans(), loadEnabledFlags()]);
  const features = new Set(ent?.features ?? []);
  const canUpgrade = permissions.has("billing.manage");
  // Ohne Berechtigung bleibt der Menüpunkt ausgeblendet.
  const items = coachNav
    .filter((i) => !i.permission || permissions.has(i.permission))
    .filter((i) => (!i.ownerOnly || membership.role === "owner") && (!i.flag || flags.has(i.flag)))
    .flatMap((i): NavItem[] => {
      if (!i.feature || features.has(i.feature)) return [i];
      const plan = requiredPlanFor(i.feature, plans);
      return plan ? [{ ...i, locked: { feature: i.feature, planName: plan.name, canUpgrade } }] : [];
    });
  return items;
});
