import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { ReferralPage } from "@/components/growth/referral-page";

export const metadata: Metadata = { title: "Empfehlen" };

/** Empfehlungsprogramm für Coaches: Gutschrift geht an die eigene Organisation, daher nur für Inhaber. */
export default async function CoachReferralPage() {
  const { membership } = await requireStaff();
  if (membership.role !== "owner") redirect("/app");
  const ent = await loadEntitlements(membership.organizationId);
  const hasPaidPlan = Boolean(ent?.hasStripe && !ent.manualGrant && ["active", "past_due"].includes(ent.status));
  return <ReferralPage hasPaidPlan={hasPaidPlan} planHref="/app/einstellungen/abo" />;
}
