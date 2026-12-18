import { Gift } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rewardProgress, sessionMinutes, type RewardMetric } from "@/lib/rewards";
import { isoDateInTz } from "@/server/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { RewardForm, RewardActions } from "./reward-forms";

export const generateMetadata = () => pageMetadata("rewards");

/** Eigene Belohnungen: selbst gesetzte Ziele mit automatischem Fortschritt. */
export default async function RewardsPage() {
  const { clientId, membership } = await requireClient();
  const isPersonal = membership.kind === "personal";
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: rewards } = await supabase.from("client_rewards").select("id, title, metric, target, starts_on, claimed_at, created_at")
    .eq("client_id", clientId).order("created_at", { ascending: false }).limit(40);
  const open = (rewards ?? []).filter((r) => !r.claimed_at);
  const since = open.reduce((m, r) => (r.starts_on < m ? r.starts_on : m), isoDateInTz(new Date()));
  const [{ data: sessions }, { data: acts }, { data: checks }] = open.length ? await Promise.all([
    supabase.from("workout_sessions").select("started_at, finished_at, paused_seconds").eq("client_id", clientId).eq("status", "completed")
      .gte("started_at", `${since}T00:00:00Z`).limit(2000),
    supabase.from("activities").select("performed_on, activity_type, duration_min, distance_km").eq("client_id", clientId).eq("status", "completed")
      .gte("performed_on", since).limit(2000),
    supabase.from("checkins").select("submitted_at").eq("client_id", clientId).not("submitted_at", "is", null).gte("submitted_at", `${since}T00:00:00Z`).limit(1000),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const data = {
    sessions: (sessions ?? []).map((s) => ({ day: isoDateInTz(new Date(s.started_at)), minutes: sessionMinutes(s.started_at, s.finished_at, s.paused_seconds) })),
    activities: (acts ?? []).map((a) => ({ day: a.performed_on ?? "", type: a.activity_type, minutes: Number(a.duration_min ?? 0), km: Number(a.distance_km ?? 0) })),
    checkins: (checks ?? []).map((c) => isoDateInTz(new Date(c.submitted_at!))),
  };
  const metrics: RewardMetric[] = isPersonal ? ["workouts", "training_minutes", "run_km"] : ["workouts", "training_minutes", "run_km", "checkins"];
  const done = (rewards ?? []).filter((r) => r.claimed_at);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t("gymTools.rewards.title")} description={t("gymTools.rewards.lead")} />
      <Card>
        <CardHeader title={t("gymTools.rewards.add")} description={t("gymTools.rewards.examples")} />
        <CardBody><RewardForm metrics={metrics} /></CardBody>
      </Card>
      <section className="space-y-3" data-testid="rewards-open">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-3">{t("gymTools.rewards.openTitle")}</h2>
        {open.length === 0 && <p className="text-sm text-fg-3">{t("gymTools.rewards.empty")}</p>}
        {open.map((r) => {
          const m = r.metric as RewardMetric;
          const value = rewardProgress(m, r.starts_on, data);
          const pct = Math.min(100, Math.round((value / r.target) * 100));
          const reached = value >= r.target;
          return (
            <Card key={r.id} className={reached ? "border-gold/70" : undefined} data-testid="reward">
              <CardBody className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-semibold [overflow-wrap:anywhere]"><Gift className="size-4 shrink-0 text-gold" aria-hidden />{r.title}</p>
                    <p className="text-xs text-fg-3">{t(`gymTools.rewards.metrics.${m}` as MessageKey)} · {t("gymTools.rewards.since", { date: formatDate(r.starts_on, locale) })}</p>
                  </div>
                  <span className="shrink-0 text-lg font-bold tabular-nums text-gold">{pct} %</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-bg-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-sm text-fg-2 tabular-nums">{t("gymTools.rewards.progress", { done: formatNumber(value, locale, m === "run_km" ? 1 : 0), target: formatNumber(r.target, locale), unit: t(`gymTools.rewards.unit.${m}` as MessageKey) })}</p>
                {reached && <p className="text-sm font-medium text-gold" data-testid="reward-reached">{t("gymTools.rewards.reached")}</p>}
                <RewardActions id={r.id} reached={reached} />
              </CardBody>
            </Card>
          );
        })}
      </section>
      {done.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-3">{t("gymTools.rewards.doneTitle")}</h2>
          <ul className="space-y-1.5">
            {done.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">✓ {r.title}</span>
                <span className="shrink-0 text-xs text-fg-3">{t("gymTools.rewards.claimed", { date: formatDate(r.claimed_at!, locale) })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
