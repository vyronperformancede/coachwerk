"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { TrendingUp } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import type { Suggestion } from "@/server/nutrition-goals";

type Decide = (input: { id: string; accept: boolean; kcal?: string | number | null }) => Promise<{ ok: boolean; error?: string; message?: string }>;

/**
 * Wochenvorschlag für das Kalorienziel.
 * canDecide: Selbst-Tracker bzw. Team mit nutrition.manage; Coach-Kunden sehen nur den Hinweis, dass der Coach prüft.
 */
export function TargetSuggestionCard({ s, canDecide, decide, refresh, coachView = false }: {
  s: Suggestion; canDecide: boolean; decide?: Decide; refresh?: () => Promise<{ ok: boolean; error?: string; message?: string }>; coachView?: boolean;
}) {
  const { t, locale } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; key: string } | null>(null);
  const nf = (v: number | null, digits = 0) => (v === null ? "–" : new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: digits ? "exceptZero" : "auto" }).format(v));
  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => start(async () => {
    setMsg(null);
    try {
      const r = await fn();
      setMsg(r.ok ? { ok: true, key: r.message ?? "common.savedSuccess" } : { ok: false, key: r.error ?? "errors.generic" });
      if (r.ok) { setCustom(null); router.refresh(); }
    } catch { setMsg({ ok: false, key: "diary.offline" }); }
  });

  return (
    <section className="rounded-xl border border-gold/40 bg-surface p-4" aria-labelledby={`ts-${s.id}`} data-testid="target-suggestion">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id={`ts-${s.id}`} className="flex items-center gap-2 font-semibold">
          <TrendingUp className="size-4 text-gold" aria-hidden />
          {s.status === "pending" ? (coachView ? t("nutriGoals.adaptive.cardTitleCoach") : t("nutriGoals.adaptive.cardTitle")) : t("nutriGoals.adaptive.title")}
        </h2>
        <span className="text-xs text-fg-3">{t("nutriGoals.adaptive.week", { date: formatDate(s.week_start, locale) })}</span>
      </div>

      {s.status === "pending" && (
        <>
          <p className="text-2xl font-semibold tabular-nums" data-testid="target-suggestion-value">{t("nutriGoals.adaptive.suggestion", { current: nf(s.current_kcal), suggested: nf(s.suggested_kcal) })}</p>
          <p className="mt-1 text-sm text-fg-3">{t("nutriGoals.adaptive.basis", { intake: nf(s.avg_intake_kcal), days: s.logged_days, trend: nf(s.weight_trend_kg_week, 2), tdee: nf(s.estimated_tdee_kcal) })}</p>
          <p className="mt-1 text-xs text-fg-3">{t("nutriGoals.adaptive.safety")}</p>
          {canDecide && decide ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button size="sm" data-testid="target-accept" loading={pending} onClick={() => run(() => decide({ id: s.id, accept: true }))}>{t("nutriGoals.adaptive.accept")}</Button>
                {custom === null && <Button size="sm" variant="secondary" onClick={() => setCustom(String(s.suggested_kcal ?? ""))}>{t("nutriGoals.adaptive.adjust")}</Button>}
                <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => decide({ id: s.id, accept: false }))}>{t("nutriGoals.adaptive.dismiss")}</Button>
              </div>
              {custom !== null && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-sm">
                    <span className="mb-1 block text-fg-3">{t("nutriGoals.adaptive.adjustLabel")}</span>
                    <Input type="number" inputMode="numeric" min={1200} max={6000} step={10} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-36" />
                  </label>
                  <Button size="sm" loading={pending} onClick={() => run(() => decide({ id: s.id, accept: true, kcal: custom }))}>{t("nutriGoals.adaptive.accept")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setCustom(null)}>{t("common.cancel")}</Button>
                </div>
              )}
            </div>
          ) : <p className="mt-3 text-sm">{t("nutriGoals.adaptive.waitingCoach")}</p>}
        </>
      )}
      {s.status === "no_change" && <p className="text-sm">{t("nutriGoals.adaptive.noChange")}</p>}
      {s.status === "insufficient" && s.reason && <p className="text-sm">{t(`nutriGoals.adaptive.insufficient.${s.reason}` as MessageKey)}</p>}
      {s.status === "accepted" && <p className="text-sm">{t("nutriGoals.adaptive.accepted")} {nf(s.applied_kcal)} kcal</p>}
      {refresh && s.status !== "accepted" && s.status !== "dismissed" && (
        <Button size="sm" variant="ghost" className="mt-2" loading={pending} onClick={() => run(refresh)}>{t("nutriGoals.adaptive.refresh")}</Button>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-success" : "text-warning"}`}>{t(msg.key as MessageKey)}</p>}
      <p className="mt-2 text-xs text-fg-3">{t("nutriGoals.adaptive.disclaimer")}</p>
    </section>
  );
}
