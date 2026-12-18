import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { ShareReferral } from "@/components/coach-growth/share-referral";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("recommendCoach");

interface MyReferral { code: string; reward: string; slug: string; site: boolean; invited: number; won: number; rewarded: number }

/** R3b: Kunden werben Kunden – eigener Link, Belohnung des Coaches und Stand der Empfehlungen. */
export default async function RecommendCoachPage() {
  const { membership } = await requireClient();
  if (membership.kind === "personal") redirect("/kunde");
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_client_referral", { p_create: true });
  const r = data as unknown as MyReferral | null;
  const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const url = r ? (r.site ? `${base}/coach/${r.slug}?ref=${r.code}` : `${base}/bewerbung/${r.slug}?ref=${r.code}`) : "";
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <PageHeader title={t("coachGrowth.client.title")} description={t("coachGrowth.client.lead", { org: membership.organizationName })} />
      {!r ? (
        <EmptyState icon={<Gift className="size-6" aria-hidden />} title={t("coachGrowth.client.offTitle")} text={t("coachGrowth.client.offText")} />
      ) : (
        <>
          <Card className="border-gold/50" data-testid="referral-reward">
            <CardBody className="flex items-start gap-3">
              <Gift className="mt-0.5 size-6 shrink-0 text-gold" aria-hidden />
              <div>
                <p className="text-sm text-fg-2">{t("coachGrowth.client.rewardLabel")}</p>
                <p className="text-lg font-semibold">{r.reward}</p>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              <p className="text-sm text-fg-2">{t("coachGrowth.client.linkLabel")}</p>
              <ShareReferral url={url} text={t("coachGrowth.client.shareText", { org: membership.organizationName })} />
              <p className="text-xs text-fg-3">{t("coachGrowth.client.code", { code: r.code })}</p>
            </CardBody>
          </Card>
          <div className="grid grid-cols-3 gap-3 text-center" data-testid="my-referral-stats">
            {([["invited", r.invited], ["won", r.won], ["rewarded", r.rewarded]] as const).map(([k, v]) => (
              <Card key={k}><CardBody className="p-3"><p className="text-2xl font-semibold tabular-nums">{v}</p><p className="text-xs text-fg-3">{t(`coachGrowth.client.stats.${k}` as MessageKey)}</p></CardBody></Card>
            ))}
          </div>
          <p className="text-xs text-fg-3">{t("coachGrowth.client.note")}</p>
        </>
      )}
    </div>
  );
}
