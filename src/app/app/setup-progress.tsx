import { loadEntitlements } from "@/server/billing";
import { OnboardingChecklist } from "@/components/growth/onboarding-checklist";

/** Einrichtungsfortschritt des Inhabers (Checkliste aus echten Daten, siehe private.onboarding_steps). */
export async function SetupProgress({ orgId }: { orgId: string }) {
  const ent = await loadEntitlements(orgId);
  return <OnboardingChecklist orgId={orgId} kind="coach" trialEnd={ent?.status === "trialing" ? ent.trialEnd : null} />;
}
