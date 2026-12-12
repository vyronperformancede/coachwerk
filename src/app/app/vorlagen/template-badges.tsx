import type { LibraryTemplate } from "@/content/templates";
import type { MessageKey } from "@/i18n/translate";
import { Badge } from "@/components/ui/feedback";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/config";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** Kennzeichen einer Vorlage (Niveau, Tage, Dauer bzw. kcal) für Karte und Detailseite. */
export function TemplateBadges({ tpl, t, locale }: { tpl: LibraryTemplate; t: T; locale: Locale }) {
  if (tpl.kind === "training") {
    return (
      <div className="flex flex-wrap gap-1.5">
        <Badge tone="gold">{t(`templateLibrary.goals.${tpl.goal}` as MessageKey)}</Badge>
        <Badge>{t(`templateLibrary.levels.${tpl.level}` as MessageKey)}</Badge>
        <Badge>{t("templateLibrary.daysPerWeek", { count: tpl.daysPerWeek })}</Badge>
        <Badge>{t("templateLibrary.minutes", { count: tpl.minutes })}</Badge>
        <Badge>{t(`templateLibrary.locations.${tpl.location}` as MessageKey)}</Badge>
        {tpl.weeks.length > 1 && <Badge>{t("templateLibrary.weeks", { count: tpl.weeks.length })}</Badge>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge tone="gold">{t(`templateLibrary.goals.${tpl.goal}` as MessageKey)}</Badge>
      <Badge>{t("templateLibrary.kcal", { count: formatNumber(tpl.kcal, locale) })}</Badge>
      {tpl.days.length > 1 && <Badge>{t("templateLibrary.dayTypes", { count: tpl.days.length })}</Badge>}
      {tpl.vegetarian && tpl.goal !== "vegetarian" && <Badge>{t("templateLibrary.goals.vegetarian")}</Badge>}
    </div>
  );
}
