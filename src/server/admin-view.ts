import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getMemberships } from "@/server/auth";
import { loadConsumerPlans, loadPlans } from "@/server/billing";
import { viewAsPlanKey, viewAsRoleOfSlug, type ViewAsRole } from "@/lib/admin-ops/view-as";

export interface ViewAsPlanOption { key: string; name: string }
export interface ViewAsState { orgId: string; plan: string }

/** Tarife für die Auswahl: Coach-Tarife (Coach + Klient) und Nutzer-Abos (Selbst-Tracker). */
export async function loadViewAsPlans(): Promise<Record<"coach" | "self", ViewAsPlanOption[]>> {
  const [coach, consumer] = await Promise.all([loadPlans(), loadConsumerPlans()]);
  return { coach: coach.map((p) => ({ key: p.key, name: p.name })), self: consumer.map((p) => ({ key: p.key, name: p.name })) };
}

/** Aktueller Tarif eines Test-Bereichs (Schlüssel bzw. trial/none). */
export async function loadViewAsPlan(orgId: string, options: ViewAsPlanOption[]): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_org_view", { p_org: orgId });
  const v = data as { plan?: string | null; subscriptionStatus?: string | null } | null;
  const key = options.find((o) => o.name === v?.plan)?.key ?? null;
  return viewAsPlanKey(v?.subscriptionStatus ?? null, key);
}

/** Bereits angelegte Test-Bereiche des Admins je Rolle mit aktuellem Tarif. */
export async function loadViewAsStates(plans: Record<"coach" | "self", ViewAsPlanOption[]>): Promise<Partial<Record<ViewAsRole, ViewAsState>>> {
  const out: Partial<Record<ViewAsRole, ViewAsState>> = {};
  await Promise.all((await getMemberships()).map(async (m) => {
    const role = viewAsRoleOfSlug(m.organizationSlug);
    if (!role) return;
    out[role] = { orgId: m.organizationId, plan: await loadViewAsPlan(m.organizationId, role === "self" ? plans.self : plans.coach) };
  }));
  return out;
}
