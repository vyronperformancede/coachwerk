import Link from "next/link";
import { Columns3 } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { scoreChurn } from "@/lib/churn-radar";
import { COMPARE_MAX, COMPARE_METRICS, bestOf, compareRows, parseCompareIds, type CompareMetric } from "@/lib/client-compare";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("clientCompare");
const DAY = 86_400_000;

export default async function ClientComparePage({ searchParams }: PageProps<"/app/kunden/vergleich">) {
  const { membership } = await requireStaff();
  const sp = await searchParams;
  const { t, locale } = await getT();
  const ids = parseCompareIds(sp.ids);
  const supabase = await createClient();
  const tz = await loadOrgTz(membership.organizationId);
  const now = requestTime();
  const today = dayInTz(new Date(now), tz);
  const [{ data: signals }, { data: weights }] = await Promise.all([
    supabase.rpc("client_churn_signals", { p_org: membership.organizationId }),
    ids.length ? supabase.from("body_measurements").select("client_id, measured_on, value").in("client_id", ids).eq("metric_key", "weight")
      .gte("measured_on", dayInTz(new Date(now - 84 * DAY), tz)).order("measured_on").limit(2000) : Promise.resolve({ data: [] as { client_id: string; measured_on: string; value: number }[] }),
  ]);
  const all = (signals ?? []).map((s) => ({ id: s.client_id, name: `${s.first_name} ${s.last_name ?? ""}`.trim(), s })).sort((a, b) => a.name.localeCompare(b.name, locale));
  const chosen = ids.map((id) => all.find((c) => c.id === id)).filter((c): c is (typeof all)[number] => !!c);
  const rows = compareRows(chosen.map(({ id, s }) => ({
    id, coachingStart: s.coaching_start, createdAt: s.created_at, workouts14: s.workouts_14, nutrition14: s.nutrition_days_14,
    checkinsDue28: s.checkins_due_28, checkinsMissed28: s.checkins_missed_28, mood7: s.mood_avg_7 == null ? null : Number(s.mood_avg_7),
    weights: (weights ?? []).filter((w) => w.client_id === id).map((w) => ({ day: w.measured_on, kg: Number(w.value) })),
    riskScore: scoreChurn(s, now, today).score,
  })), today);
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const fmt = (m: CompareMetric, v: number | null) => {
    if (v == null) return "–";
    if (m === "checkinRate") return `${v} %`;
    if (m === "weight") return `${v > 0 ? "+" : ""}${nf.format(v)} kg`;
    if (m === "mood7") return `${nf.format(v)} / 5`;
    return nf.format(v);
  };
  const slots = Array.from({ length: COMPARE_MAX }, (_, i) => ids[i] ?? "");

  return (
    <>
      <Link href="/app/kunden" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("nav.clients")}</Link>
      <PageHeader title={t("coachExtra.compare.title")} description={t("coachExtra.compare.lead")} />
      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]" data-testid="compare-form">
        {slots.map((v, i) => (
          <label key={i} className="text-sm">
            <span className="sr-only">{t("coachExtra.compare.slot", { n: i + 1 })}</span>
            <Select name="ids" defaultValue={v}>
              <option value="">{t("coachExtra.compare.slot", { n: i + 1 })}</option>
              {all.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </label>
        ))}
        <Button type="submit">{t("coachExtra.compare.submit")}</Button>
      </form>
      {rows.length < 2 ? (
        <EmptyState icon={<Columns3 className="size-6" aria-hidden />} title={t("coachExtra.compare.emptyTitle")} text={t("coachExtra.compare.emptyText")} />
      ) : (
        <>
        <div className="grid gap-3 md:hidden" data-testid="compare-cards">
          {COMPARE_METRICS.map((m) => {
            const best = bestOf(rows, m);
            return (
              <Card key={m}>
                <CardBody className="space-y-2">
                  <div>
                    <p className="font-medium text-fg">{t(`coachExtra.compare.metrics.${m}` as MessageKey)}</p>
                    <p className="text-xs text-fg-3">{t(`coachExtra.compare.hints.${m}` as MessageKey)}</p>
                  </div>
                  <ul className="divide-y divide-line text-sm tabular-nums">
                    {rows.map((r, i) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate text-fg-2">{chosen[i]?.name}</span>
                        <span className={cn("shrink-0", best === r.id && "font-semibold text-gold", m === "risk" && (r.values.risk ?? 0) >= 50 && "text-danger")}>{fmt(m, r.values[m])}</span>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            );
          })}
        </div>
        <Card data-testid="compare-table" className="hidden md:block">
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full min-w-[32rem] text-sm tabular-nums">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-3 text-left text-xs font-medium text-fg-3">{t("coachExtra.compare.metric")}</th>
                  {chosen.map((c) => (
                    <th key={c.id} scope="col" className="px-4 py-3 text-right font-semibold">
                      <Link href={`/app/kunden/${c.id}`} className="hover:text-gold">{c.name}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_METRICS.map((m) => {
                  const best = bestOf(rows, m);
                  return (
                    <tr key={m} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-3 text-left font-normal">
                        <span className="block text-fg">{t(`coachExtra.compare.metrics.${m}` as MessageKey)}</span>
                        <span className="block text-xs text-fg-3">{t(`coachExtra.compare.hints.${m}` as MessageKey)}</span>
                      </th>
                      {rows.map((r) => (
                        <td key={r.id} className={cn("px-4 py-3 text-right", best === r.id && "font-semibold text-gold", m === "risk" && (r.values.risk ?? 0) >= 50 && "text-danger")}>
                          {fmt(m, r.values[m])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>
        </>
      )}
      <p className="mt-3 text-xs text-fg-3">{t("coachExtra.compare.note")}</p>
    </>
  );
}
