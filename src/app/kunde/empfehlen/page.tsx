import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireClient } from "@/server/auth";
import { loadPersonalEntitlements } from "@/server/billing";
import { ReferralPage } from "@/components/growth/referral-page";

export const metadata: Metadata = { title: "Empfehlen" };

/** Empfehlungsprogramm für Selbst-Tracker (nur im persönlichen Bereich). */
export default async function PersonalReferralPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const ent = await loadPersonalEntitlements();
  const hasPaidPlan = Boolean(ent?.hasStripe && ["active", "past_due"].includes(ent.status));
  return <ReferralPage hasPaidPlan={hasPaidPlan} planHref="/kunde/abo" />;
}
