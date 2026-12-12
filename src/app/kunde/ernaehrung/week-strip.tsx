import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { cn } from "@/components/ui/cn";

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Wochenleiste Mo–So: Tag antippen, Punkt = an diesem Tag wurde etwas eingetragen. Zukünftige Tage sind gesperrt. */
export async function WeekStrip({ date, today, weekStart, filled }: { date: string; today: string; weekStart: string; filled: string[] }) {
  const { t, locale } = await getT();
  const names = t("diary2.weekdaysShort").split(",");
  const days = Array.from({ length: 7 }, (_, i) => shift(weekStart, i));
  const nextWeek = shift(weekStart, 7);
  return (
    <nav className="space-y-1" aria-label={t("diary.week")}>
      <div className="flex items-center justify-between px-1 text-sm">
        <Link href={`/kunde/ernaehrung?date=${shift(date, -7)}`} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("diary2.prevWeek")}><ChevronLeft className="size-5" aria-hidden /></Link>
        <span className="font-medium">{date === today ? t("diary.today") : formatDate(date, locale)}</span>
        {nextWeek <= today
          ? <Link href={`/kunde/ernaehrung?date=${shift(date, 7) > today ? today : shift(date, 7)}`} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("diary2.nextWeek")}><ChevronRight className="size-5" aria-hidden /></Link>
          : date !== today ? <Link href="/kunde/ernaehrung" className="flex min-h-11 items-center px-2 text-gold">{t("diary.today")}</Link> : <span className="size-11" />}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const future = d > today;
          const active = d === date;
          const inner = (
            <>
              <span className="text-[11px] text-fg-3">{names[i]}</span>
              <span className="text-base font-semibold tabular-nums">{Number(d.slice(8))}</span>
              <span className={cn("size-1.5 rounded-full", filled.includes(d) ? "bg-gold" : "bg-transparent")} aria-hidden />
            </>
          );
          const cls = cn("flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border", active ? "border-gold bg-gold/10" : "border-line bg-surface", future && "opacity-40");
          return (
            <li key={d}>
              {future ? <span className={cls} aria-disabled>{inner}</span> : (
                <Link href={`/kunde/ernaehrung?date=${d}`} className={cls} aria-current={active ? "date" : undefined} aria-label={`${formatDate(d, locale)}${filled.includes(d) ? " ✓" : ""}`}>{inner}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
