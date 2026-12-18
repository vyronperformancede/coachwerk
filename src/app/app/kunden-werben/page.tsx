import { Gift } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { RewardToggle } from "@/components/coach-growth/buttons";
import { saveClientReferralProgramAction } from "@/server/coach-growth-actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("clientReferrals");

/** R3b: Kunden werben Kunden. Belohnung festlegen, Empfehlungen der Kunden sehen und Belohnungen abhaken. */
export default async function ClientReferralsPage() {
  await requireFeature("crm");
  const { membership } = await requirePermission("leads.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const org = membership.organizationId;
  const [{ data: program }, { data: codes }] = await Promise.all([
    supabase.from("client_referral_programs").select("enabled, reward").eq("organization_id", org).maybeSingle(),
    supabase.from("referral_codes").select("id, code, client_id, clients(first_name, last_name)").eq("organization_id", org).not("client_id", "is", null).limit(500),
  ]);
  const byCode = new Map((codes ?? []).map((c) => [c.id, c]));
  const { data: leads } = byCode.size ? await supabase.from("leads").select("id, first_name, last_name, status, created_at, referral_code_id, reward_given_at, converted_client_id")
    .eq("organization_id", org).in("referral_code_id", [...byCode.keys()]).order("created_at", { ascending: false }).limit(300) : { data: [] };
  const list = leads ?? [];
  const won = list.filter((l) => l.status === "won" || l.converted_client_id).length;
  const open = list.filter((l) => (l.status === "won" || l.converted_client_id) && !l.reward_given_at).length;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("coachGrowth.referrals.title")} description={t("coachGrowth.referrals.lead")} />
      <Card>
        <CardHeader title={t("coachGrowth.referrals.settings")} />
        <CardBody>
          <ActionForm action={saveClientReferralProgramAction} submitLabel={t("common.save")}>
            <Checkbox name="enabled" defaultChecked={program?.enabled ?? false} label={t("coachGrowth.referrals.enable")} />
            <Field label={t("coachGrowth.referrals.reward")} hint={t("coachGrowth.referrals.rewardHint")}>
              {(p) => <Input {...p} name="reward" maxLength={200} defaultValue={program?.reward ?? ""} placeholder={t("coachGrowth.referrals.rewardPlaceholder")} />}
            </Field>
          </ActionForm>
        </CardBody>
      </Card>
      <div className="grid grid-cols-3 gap-3 text-center" data-testid="referral-stats">
        {([["invited", list.length], ["won", won], ["open", open]] as const).map(([k, v]) => (
          <Card key={k}><CardBody className="p-3"><p className="text-2xl font-semibold tabular-nums">{v}</p><p className="text-xs text-fg-3">{t(`coachGrowth.referrals.stats.${k}` as MessageKey)}</p></CardBody></Card>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<Gift className="size-6" aria-hidden />} title={t("coachGrowth.referrals.emptyTitle")} text={t("coachGrowth.referrals.emptyText")} />
      ) : (
        <Card data-testid="referral-list">
          <ul className="divide-y divide-line">
            {list.map((l) => {
              const code = l.referral_code_id ? byCode.get(l.referral_code_id) : undefined;
              const by = code?.clients ? `${code.clients.first_name} ${code.clients.last_name ?? ""}`.trim() : "–";
              const isWon = l.status === "won" || !!l.converted_client_id;
              return (
                <li key={l.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">{`${l.first_name} ${l.last_name ?? ""}`.trim()}
                      <Badge tone={isWon ? "success" : "neutral"}>{t(`leads.statuses.${l.status}` as MessageKey)}</Badge></p>
                    <p className="text-xs text-fg-3">{t("coachGrowth.referrals.by", { name: by, date: formatDate(l.created_at, locale) })}</p>
                  </div>
                  {isWon && <RewardToggle id={l.id} given={!!l.reward_given_at} />}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
