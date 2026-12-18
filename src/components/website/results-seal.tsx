import { BadgeCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { ResultsSeal } from "@/server/site";

/** N17: Ergebnis-Siegel mit anonymen Durchschnittswerten (Coach-Website und Vorschau). */
export async function ResultsSealView({ seal }: { seal: ResultsSeal }) {
  const { t, locale } = await getT();
  return (
    <div className="space-y-3 rounded-[var(--radius-card)] border border-gold/50 bg-gold/5 p-5" data-testid="results-seal">
      <p className="flex items-center gap-2 font-semibold"><BadgeCheck className="size-5 text-gold" aria-hidden />{t("smart.seal.title")}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {seal.avg_kg_12w != null && (
          <div><dt className="text-2xl font-semibold text-gold">{t("smart.seal.kg", { kg: `${seal.avg_kg_12w > 0 ? "+" : ""}${formatNumber(seal.avg_kg_12w, locale, 1)}` })}</dt>
            <dd className="text-sm text-fg-2">{t("smart.seal.base", { n: seal.clients })}</dd></div>
        )}
        {seal.checkin_rate != null && (
          <div><dt className="text-2xl font-semibold text-gold">{t("smart.seal.checkins", { pct: formatNumber(seal.checkin_rate * 100, locale) })}</dt>
            <dd className="text-sm text-fg-2">{t("smart.seal.checkinsBase")}</dd></div>
        )}
      </dl>
      <p className="text-xs text-fg-3">{t("smart.seal.verified")}</p>
    </div>
  );
}
