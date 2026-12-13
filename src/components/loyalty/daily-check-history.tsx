import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { averages, DAILY_KINDS, lastDays, lowStreak, type DailyRow } from "@/lib/loyalty/daily-check";

const TONE: Record<number, string> = { 1: "bg-danger", 2: "bg-warning", 3: "bg-fg-3", 4: "bg-gold/60", 5: "bg-gold" };

/** Verlauf der Ein-Tipp-Abfrage (14 Tage) für Kunde und Coach; Coach sieht Hinweis bei mehreren schlechten Tagen. */
export async function DailyCheckHistory({ clientId, today, forCoach = false }: { clientId: string; today: string; forCoach?: boolean }) {
  const { t, locale } = await getT();
  const days = lastDays(today, 14);
  const supabase = await createClient();
  const { data } = await supabase.from("daily_checks").select("log_date, mood, energy, sleep").eq("client_id", clientId).gte("log_date", days[0]).order("log_date");
  const rows = (data ?? []) as DailyRow[];
  if (!rows.length && !forCoach) return null;
  const byDay = new Map(rows.map((r) => [r.log_date, r]));
  const avg = averages(rows);
  const low = forCoach ? DAILY_KINDS.filter((k) => lowStreak(rows, k)) : [];
  return (
    <Card data-testid="daily-check-history">
      <CardHeader title={t("loyalty.daily.historyTitle")} description={t(forCoach ? "loyalty.daily.historyCoach" : "loyalty.daily.historyClient")} />
      <CardBody className="space-y-3">
        {!rows.length && <p className="text-sm text-fg-3">{t("loyalty.daily.empty")}</p>}
        {low.length > 0 && <Alert tone="warning">{t("loyalty.daily.lowHint", { kinds: low.map((k) => t(`loyalty.daily.kinds.${k}`)).join(", ") })}</Alert>}
        {rows.length > 0 && DAILY_KINDS.map((kind) => (
          <div key={kind} className="flex items-center gap-3">
            <span className="w-20 shrink-0 text-sm text-fg-2">{t(`loyalty.daily.kinds.${kind}`)}</span>
            <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
              {days.map((d) => {
                const v = byDay.get(d)?.[kind] ?? null;
                return (
                  <span key={d} title={`${formatDate(d, locale)}: ${v ?? "–"}`}
                    className={cn("h-5 rounded-sm", v ? TONE[v] : "border border-line")}>
                    <span className="sr-only">{formatDate(d, locale)}: {v ? t(`loyalty.daily.levels.l${v}` as "loyalty.daily.levels.l1") : "–"}</span>
                  </span>
                );
              })}
            </div>
            <span className="w-10 shrink-0 text-right text-sm tabular-nums">{avg[kind] != null ? formatNumber(avg[kind]!, locale, 1) : "–"}</span>
          </div>
        ))}
        {rows.length > 0 && <p className="text-xs text-fg-3">{t("loyalty.daily.legend")}</p>}
      </CardBody>
    </Card>
  );
}
