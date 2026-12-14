import { Gift } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard, type BadgeTone } from "@/components/ui/feedback";
import { ReferralShare } from "./referral-share";

const tone: Record<string, BadgeTone> = { registered: "neutral", trial: "info", qualified: "warning", rewarded: "success", capped: "neutral", ineligible: "neutral" };

/** Empfehlungsseite für Coaches (/app/empfehlen) und Selbst-Tracker (/kunde/empfehlen). */
export async function ReferralPage({ hasPaidPlan, planHref }: { hasPaidPlan: boolean; planHref: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: code } = await supabase.rpc("my_referral_code");
  if (!code) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader title={t("growth.referral.title")} />
        <Alert tone="info">{t("growth.referral.paused")}</Alert>
      </div>
    );
  }
  const [{ data: rows }, { data: settings }, { data: audience }] = await Promise.all([
    supabase.rpc("my_referrals"),
    supabase.rpc("referral_code_bonus", { p_code: code }),
    supabase.rpc("my_referral_audience"),
  ]);
  // Coach-Inhaber: nur neue Coaches zählen (Gutschrift geht an die Coach-Organisation)
  const coach = audience === "coach";
  const list = rows ?? [];
  const rewarded = list.filter((r) => r.status === "rewarded");
  const waiting = list.filter((r) => r.status === "qualified").length;
  const credit = rewarded.reduce((s, r) => s + (r.reward_cents ?? 0), 0);
  const link = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/e/${code}`;
  const days = typeof settings === "number" ? settings : 14;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("growth.referral.title")} description={t(coach ? "growth.referral.subtitleCoach" : "growth.referral.subtitle", { product: brand.productName, days })} />
      <Card>
        <CardBody>
          <ReferralShare link={link} shareText={t(coach ? "growth.referral.shareTextCoach" : "growth.referral.shareText", { product: brand.productName, days })} />
        </CardBody>
      </Card>
      {waiting > 0 && !hasPaidPlan && (
        <Alert tone="warning">
          {t("growth.referral.waitingForPlan")} <a href={planHref} className="text-gold underline underline-offset-2">{t("growth.referral.choosePlan")}</a>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("growth.referral.statInvited")} value={list.length} />
        <StatCard label={t("growth.referral.statRewarded")} value={rewarded.length} />
        <StatCard label={t("growth.referral.statCredit")} value={formatMoney(credit, locale, rewarded[0]?.reward_currency ?? "EUR")} />
      </div>
      <Card>
        <CardHeader title={t("growth.referral.howTitle")} />
        <CardBody>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-fg-2">
            <li>{t(coach ? "growth.referral.how1Coach" : "growth.referral.how1")}</li>
            <li>{t("growth.referral.how2", { days })}</li>
            <li>{t(coach ? "growth.referral.how3Coach" : "growth.referral.how3")}</li>
          </ol>
          <p className="mt-3 text-xs text-fg-3">{t(coach ? "growth.referral.termsCoach" : "growth.referral.terms")}</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("growth.referral.listTitle")} description={t("growth.referral.listPrivacy")} />
        <CardBody>
          {list.length === 0 ? (
            <EmptyState icon={<Gift className="size-6" aria-hidden />} title={t("growth.referral.empty")} text={t("growth.referral.emptyText")} />
          ) : (
            <ul className="divide-y divide-line text-sm" data-testid="referral-list">
              {list.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="min-w-0">
                    {t("growth.referral.registeredOn", { date: formatDate(r.created_at, locale) })}
                    {r.status === "ineligible" && r.ineligible_reason && (
                      <span className="block text-xs text-fg-3">{t(`growth.referral.reason.${r.ineligible_reason}` as MessageKey)}</span>
                    )}
                  </span>
                  <span className="flex items-center gap-2">
                    {r.status === "rewarded" && r.reward_cents != null && <span className="text-fg-2">{formatMoney(r.reward_cents, locale, r.reward_currency ?? "EUR")}</span>}
                    <Badge tone={tone[r.status] ?? "neutral"}>{t(`growth.referral.status.${r.status}` as MessageKey)}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
