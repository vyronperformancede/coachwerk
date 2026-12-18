"use client";
import { useState, useTransition } from "react";
import { Check, UserCheck, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { toggleReferralRewardAction, updateWaitlistEntryAction } from "@/server/coach-growth-actions";

export function WaitlistButtons({ id }: { id: string }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (to: "contacted" | "rejected") => start(async () => {
    const r = await updateWaitlistEntryAction({ id, to });
    setError(r.ok ? null : r.error);
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" loading={busy} onClick={() => run("contacted")} data-testid="waitlist-offer"><UserCheck className="size-4" aria-hidden />{t("coachGrowth.waitlist.offer")}</Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => run("rejected")}><X className="size-4" aria-hidden />{t("coachGrowth.waitlist.remove")}</Button>
      {error && <p role="alert" className="text-xs text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}

export function RewardToggle({ id, given }: { id: string; given: boolean }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  return (
    <Button size="sm" variant={given ? "secondary" : "primary"} loading={busy} aria-pressed={given} data-testid="reward-toggle"
      onClick={() => start(async () => { await toggleReferralRewardAction({ id, given: !given }); })}>
      {given ? <><Check className="size-4" aria-hidden />{t("coachGrowth.referrals.rewarded")}</> : t("coachGrowth.referrals.markRewarded")}
    </Button>
  );
}
