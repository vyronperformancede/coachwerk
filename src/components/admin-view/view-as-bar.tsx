import { isSuperAdmin, type Membership } from "@/server/auth";
import { viewAsRoleOfSlug } from "@/lib/admin-ops/view-as";
import { loadViewAsPlan, loadViewAsPlans } from "@/server/admin-view";
import { ViewAsBar } from "./view-as-switcher";

/** Zeigt die Admin-Ansicht-Leiste nur im eigenen Test-Bereich eines Super-Admins. */
export async function AdminViewBar({ membership }: { membership: Membership | null }) {
  const role = viewAsRoleOfSlug(membership?.organizationSlug);
  if (!membership || !role || !(await isSuperAdmin())) return null;
  const plans = await loadViewAsPlans();
  const plan = await loadViewAsPlan(membership.organizationId, role === "self" ? plans.self : plans.coach);
  return <ViewAsBar role={role} plan={plan} plans={plans} />;
}
