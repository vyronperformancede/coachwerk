import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { PageHeader } from "@/components/ui/feedback";
import { PartnerView, type PartnerInfo } from "./partner-view";

export const generateMetadata = () => pageMetadata("trainingPartner");

/** Trainingspartner (nur Selbst-Tracker): Einladungscode, Partnerliste mit Live-Sätzen und Anfeuern. */
export default async function TrainingPartnerPage() {
  const { membership, user } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: invite }, { data: overview }] = await Promise.all([
    supabase.from("partner_invites").select("code").eq("user_id", user.id).maybeSingle(),
    supabase.rpc("partner_overview"),
  ]);
  const partners = (overview ?? []) as unknown as PartnerInfo[];
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <PageHeader title={t("together.partner.title")} description={t("together.partner.lead")} />
      <PartnerView code={invite?.code ?? null} partners={partners} now={new Date().toISOString()} />
    </div>
  );
}
