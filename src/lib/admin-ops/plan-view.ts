import { clientNav, coachNav, type NavItem } from "@/components/layout/nav-config";
import { requiredPlanFor, type PlanFeatureInfo } from "@/lib/plan-features";

export type ViewRole = "coach" | "client" | "self";
export type ViewState = "included" | "locked" | "unavailable" | "flagOff";
export interface ViewItem { item: NavItem; state: ViewState; planName?: string }

/**
 * Menü einer Rolle für gegebene Freischaltungen (Admin-Vorschau, keine Anmeldung als Nutzer).
 * Coach: Inhaber mit allen Rechten. Klient: Punkte des Coach-Tarifs. Selbst-Tracker: persönliche Punkte.
 * Gesperrte Punkte nennen den kleinsten Tarif (für Klienten aus den Coach-Tarifen).
 */
export function planView(role: ViewRole, features: ReadonlySet<string>, plans: PlanFeatureInfo[], flags: ReadonlySet<string>): ViewItem[] {
  const base = role === "coach" ? coachNav : clientNav.filter((i) => (role === "self" ? i.personal : !i.personalOnly));
  return base.map((item): ViewItem => {
    if (item.flag && !flags.has(item.flag)) return { item, state: "flagOff" };
    if (!item.feature || features.has(item.feature)) return { item, state: "included" };
    const plan = requiredPlanFor(item.feature, plans);
    return plan ? { item, state: "locked", planName: plan.name } : { item, state: "unavailable" };
  });
}
