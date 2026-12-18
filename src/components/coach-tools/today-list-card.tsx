import Link from "next/link";
import { AlarmClock, Brain, CakeSlice, ClipboardCheck, ListTodo, MessageCircleQuestion, TriangleAlert } from "lucide-react";
import { getT } from "@/i18n/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { todayMinutes, type TodayItem, type TodayKind } from "@/lib/coach-tools/today-list";

const ICONS: Record<TodayKind, typeof ListTodo> = {
  checkinReview: ClipboardCheck, checkinOverdue: AlarmClock, churn: TriangleAlert, question: MessageCircleQuestion, birthday: CakeSlice, memory: Brain,
};

/** M16: Heute-Liste auf dem Coach-Dashboard. */
export async function TodayListCard({ list }: { list: { items: TodayItem[]; more: number; totalMinutes: number } }) {
  const { t } = await getT();
  return (
    <Card data-testid="today-list">
      <CardHeader title={<span className="flex items-center gap-2"><ListTodo className="size-4 text-gold" aria-hidden />{t("coachTools.today.title")}</span>}
        description={list.items.length ? t("coachTools.today.total", { count: list.items.length + list.more, min: list.totalMinutes }) : undefined} />
      {list.items.length === 0 ? <CardBody><p className="text-sm text-fg-3">{t("coachTools.today.empty")}</p></CardBody> : (
        <ul className="divide-y divide-line">
          {list.items.map((i) => {
            const Icon = ICONS[i.kind];
            return (
              <li key={`${i.kind}:${i.clientId}:${i.href}`}>
                <Link href={i.href} className="flex min-h-12 items-center gap-3 px-5 py-2.5 hover:bg-surface-2">
                  <Icon className={i.kind === "churn" ? "size-4 shrink-0 text-danger" : "size-4 shrink-0 text-gold"} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{i.name}</span>
                    <span className="block truncate text-xs text-fg-3">
                      {i.kind === "question" ? t("coachTools.today.kinds.question", { count: i.count ?? 1 }) : t(`coachTools.today.kinds.${i.kind}`)}
                      {i.detail ? ` · ${i.detail}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-fg-3">{t("coachTools.today.minutes", { min: todayMinutes(i) })}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {list.more > 0 && <CardBody className="pt-2"><p className="text-xs text-fg-3">{t("coachTools.today.more", { count: list.more })}</p></CardBody>}
    </Card>
  );
}
