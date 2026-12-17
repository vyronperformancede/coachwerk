import type { getT } from "@/i18n/server";
import type { Locale } from "@/i18n/config";
import { formatMoney, formatNumber } from "@/i18n/format";
import {
  SMALL_BUSINESS_CURRENT_YEAR_LIMIT_CENTS, SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS, smallBusinessAlert, type Level, type SmallBusinessStatus,
} from "@/lib/admin-insights";
import { Alert } from "@/components/ui/feedback";
import { MeterBar } from "./insight-filters";

type T = Awaited<ReturnType<typeof getT>>["t"];
const tone = (l: Level): "danger" | "warning" | "gold" => (l === "over" ? "danger" : l === "warn" ? "warning" : "gold");

/** Kleinunternehmer-Wächter: Umsatz gegen 25.000 € (entscheidet über das Folgejahr) und 100.000 € (laufendes Jahr). */
export function SmallBusinessWatch({ s, platformCents, year, t, locale }: { s: SmallBusinessStatus; platformCents: number; year: number; t: T; locale: Locale }) {
  const money = (c: number) => formatMoney(c, locale, "EUR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const pct = (v: number) => formatNumber(v, locale, 1);
  const alert = smallBusinessAlert(s);
  const messages: string[] = [];
  if (s.priorYearOver) messages.push(t("adminInsights.smallBusiness.priorOver"));
  if (s.nextYear === "over") messages.push(t("adminInsights.smallBusiness.nextOver", { year, next: year + 1 }));
  else if (s.nextYear === "warn") messages.push(t("adminInsights.smallBusiness.nextWarn", { pct: pct(s.pctOfPriorLimit), year, next: year + 1 }));
  if (s.nextYear === "ok" && s.projectedNextYear === "over") messages.push(t("adminInsights.smallBusiness.projectedWarn", { amount: money(s.projectedYearCents) }));
  if (s.currentYear === "over") messages.push(t("adminInsights.smallBusiness.currentOver"));
  else if (s.currentYear === "warn") messages.push(t("adminInsights.smallBusiness.currentWarn", { pct: pct(s.pctOfCurrentLimit) }));

  return (
    <div className="space-y-4" data-testid="small-business-watch">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs text-fg-3">{t("adminInsights.smallBusiness.thisYear", { year })}</p>
          <p className="text-2xl font-semibold tabular-nums">{money(s.totalThisYearCents)}</p>
          <p className="text-xs text-fg-3">{t("adminInsights.smallBusiness.thisYearHint", { platform: money(platformCents), other: money(s.totalThisYearCents - platformCents) })}</p>
        </div>
        <div>
          <p className="text-xs text-fg-3">{t("adminInsights.smallBusiness.projected")}</p>
          <p className="text-2xl font-semibold tabular-nums">{money(s.projectedYearCents)}</p>
          <p className="text-xs text-fg-3">{t("adminInsights.smallBusiness.projectedHint")}</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-sm"><span>{t("adminInsights.smallBusiness.barPrior", { next: year + 1 })}</span><span className="tabular-nums text-fg-2">{t("adminInsights.smallBusiness.ofPrior", { pct: pct(s.pctOfPriorLimit) })}</span></div>
        <MeterBar value={s.totalThisYearCents} max={SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS} tone={tone(s.nextYear)} label={t("adminInsights.smallBusiness.barPrior", { next: year + 1 })} />
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-sm"><span>{t("adminInsights.smallBusiness.barCurrent")}</span><span className="tabular-nums text-fg-2">{t("adminInsights.smallBusiness.ofCurrent", { pct: pct(s.pctOfCurrentLimit) })}</span></div>
        <MeterBar value={s.totalThisYearCents} max={SMALL_BUSINESS_CURRENT_YEAR_LIMIT_CENTS} tone={tone(s.currentYear)} label={t("adminInsights.smallBusiness.barCurrent")} />
      </div>
      {alert === "ok"
        ? <Alert tone="success">{t("adminInsights.smallBusiness.ok")}</Alert>
        : <Alert tone={alert === "over" ? "danger" : "warning"}>{messages.map((m) => <p key={m}>{m}</p>)}</Alert>}
      <p className="text-xs text-fg-3">{t("adminInsights.smallBusiness.note")}</p>
    </div>
  );
}
