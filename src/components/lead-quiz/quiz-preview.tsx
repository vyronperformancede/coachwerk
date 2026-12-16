import { CalendarDays, Dumbbell, Lightbulb, Salad, Target } from "lucide-react";
import type { TranslateFn } from "@/i18n/translate";
import type { QuizPreview } from "@/lib/lead-quiz";

/** Kurze Wochentagsnamen in der Sprache der Seite (Montag zuerst). */
function weekdayNames(locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

/** Regelbasierte Plan-Vorschau des Lead-Quiz (öffentliches Quiz und Interessentenakte). */
export function QuizPreviewView({ preview, t, locale, compact }: { preview: QuizPreview; t: TranslateFn; locale: string; compact?: boolean }) {
  const days = weekdayNames(locale);
  const item = (icon: React.ReactNode, title: string, text: string) => (
    <div className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-gold" aria-hidden>{icon}</span>
      <div className="min-w-0"><p className="text-sm font-medium text-fg">{title}</p><p className="text-sm text-fg-2">{text}</p></div>
    </div>
  );
  return (
    <div className="space-y-5" data-testid="quiz-preview">
      <div className="space-y-2">
        <p className="text-sm font-medium text-fg">{t("leadQuiz.result.week")}</p>
        <ol className="grid grid-cols-1 gap-1 sm:grid-cols-7 sm:text-center">
          {preview.week.map((s, i) => (
            <li key={i} className={`flex min-w-0 items-center gap-3 rounded-lg border px-3 py-1.5 sm:flex-col sm:gap-1 sm:px-0.5 sm:py-2 ${s === "rest" ? "border-line text-fg-3" : "border-gold/50 bg-gold/10 text-fg"}`}>
              <span className="w-8 shrink-0 text-xs uppercase text-fg-3 sm:w-auto sm:text-[11px]">{days[i]}</span>
              <span className="min-w-0 break-words text-sm leading-tight hyphens-auto sm:w-full sm:text-xs">{t(`leadQuiz.result.sessions.${s}`)}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className={compact ? "space-y-3" : "grid gap-4 sm:grid-cols-2"}>
        {item(<CalendarDays className="size-5" />, t("leadQuiz.result.split"),
          `${t(`leadQuiz.result.splits.${preview.split}`)} · ${t(`leadQuiz.result.minutes.${preview.minutes}`)} · ${t("leadQuiz.result.steps", { steps: preview.steps.toLocaleString(locale) })}`)}
        {item(<Dumbbell className="size-5" />, t("leadQuiz.result.equipmentTitle"), t(`leadQuiz.result.equipment.${preview.equipment}`))}
        {item(<Salad className="size-5" />, t("leadQuiz.result.nutritionTitle"), t(`leadQuiz.result.nutrition.${preview.nutrition}`))}
        {item(<Lightbulb className="size-5" />, t("leadQuiz.result.tipTitle"), t(`leadQuiz.result.tip.${preview.tip}`))}
        {item(<Target className="size-5" />, t("leadQuiz.result.phaseTitle"), t(`leadQuiz.result.phase.${preview.phase}`))}
      </div>
    </div>
  );
}
