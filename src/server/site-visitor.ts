import "server-only";
import { cache } from "react";
import { getActiveMembership, getPermissions, getSessionUser, isSuperAdmin } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";

export interface SiteVisitor {
  /** Angemeldet und kein Plattform-Admin: Registrierungs- und Testaufrufe werden ausgeblendet. */
  member: boolean;
  /** Ziel für „Zum Portal“ */
  home: "/app" | "/kunde" | "/admin" | "/onboarding";
  /** Aktueller Tarif der aktiven Coach-Organisation (nur Teammitglieder) */
  plan: { key: string; status: string; canManage: boolean } | null;
  /** Selbst-Tracker im eigenen persönlichen Bereich (Nutzer-Abo unter /kunde/abo) */
  personal?: boolean;
}

const ANONYMOUS: SiteVisitor = { member: false, home: "/app", plan: null };

/** Anmeldestatus für die öffentliche Website (einmal pro Anfrage). */
export const getSiteVisitor = cache(async (): Promise<SiteVisitor> => {
  const user = await getSessionUser();
  if (!user) return ANONYMOUS;
  if (await isSuperAdmin()) return { member: false, home: "/admin", plan: null };
  const staff = await getActiveMembership("staff");
  if (staff) {
    const [ent, perms] = await Promise.all([loadEntitlements(staff.organizationId), getPermissions(staff.organizationId)]);
    const plan = ent?.plan ? { key: ent.plan, status: ent.status, canManage: perms.has("billing.manage") } : null;
    return { member: true, home: "/app", plan };
  }
  const client = await getActiveMembership("client");
  if (client) return { member: true, home: "/kunde", plan: null, personal: client.kind === "personal" };
  return { member: true, home: "/onboarding", plan: null };
});
