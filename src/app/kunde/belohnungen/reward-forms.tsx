"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import type { RewardMetric } from "@/lib/rewards";
import { claimRewardAction, createRewardAction, removeRewardAction } from "@/server/gym-tools-actions";

const DEFAULT_TARGET: Record<RewardMetric, number> = { workouts: 20, training_minutes: 1000, run_km: 50, checkins: 8 };

export function RewardForm({ metrics }: { metrics: RewardMetric[] }) {
  const { t } = useT();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [metric, setMetric] = useState<RewardMetric>(metrics[0]);
  const [target, setTarget] = useState(String(DEFAULT_TARGET[metrics[0]]));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const submit = () => start(async () => {
    const r = await createRewardAction({ title, metric, target: Number(target) });
    setMsg(r.ok ? { ok: true, text: "gymTools.rewards.saved" } : { ok: false, text: r.error });
    if (r.ok) { setTitle(""); router.refresh(); }
  });
  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_10rem_7rem]" onSubmit={(e) => { e.preventDefault(); submit(); }} data-testid="reward-form">
      <label className="block space-y-1 text-sm">
        <span className="text-fg-2">{t("gymTools.rewards.name")}</span>
        <Input value={title} maxLength={80} required placeholder={t("gymTools.rewards.namePlaceholder")} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-fg-2">{t("gymTools.rewards.metric")}</span>
        <Select value={metric} onChange={(e) => { const m = e.target.value as RewardMetric; setMetric(m); setTarget(String(DEFAULT_TARGET[m])); }}>
          {metrics.map((m) => <option key={m} value={m}>{t(`gymTools.rewards.metrics.${m}` as MessageKey)}</option>)}
        </Select>
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-fg-2">{t("gymTools.rewards.target")}</span>
        <Input inputMode="numeric" value={target} onChange={(e) => /^\d{0,6}$/.test(e.target.value) && setTarget(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" disabled={pending || !title.trim() || !Number(target)}>{t("gymTools.rewards.add")}</Button>
        {msg && <span className={msg.ok ? "text-sm text-success" : "text-sm text-danger"} role="status">{t(msg.text as MessageKey)}</span>}
      </div>
    </form>
  );
}

export function RewardActions({ id, reached }: { id: string; reached: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState(false);
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {reached && (
        <Button size="sm" disabled={pending} data-testid="reward-claim" onClick={() => start(async () => { const r = await claimRewardAction(id); if (r.ok) router.refresh(); })}>
          {t("gymTools.rewards.claim")}
        </Button>
      )}
      {ask ? (
        <>
          <span className="self-center text-xs text-fg-2">{t("gymTools.rewards.removeConfirm")}</span>
          <Button size="sm" variant="secondary" onClick={() => setAsk(false)}>{t("common.no")}</Button>
          <Button size="sm" variant="danger" disabled={pending} onClick={() => start(async () => { const r = await removeRewardAction(id); if (r.ok) router.refresh(); })}>{t("common.yes")}</Button>
        </>
      ) : <Button size="sm" variant="ghost" onClick={() => setAsk(true)}>{t("gymTools.rewards.remove")}</Button>}
    </div>
  );
}
