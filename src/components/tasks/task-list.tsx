import { CheckCircle2, Circle } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { requestTime } from "@/lib/time";
import { toggleTaskAction } from "@/app/app/aufgaben/actions";

export interface TaskRow { id: string; title: string; status: string; due_at: string | null; priority: string; audience: string }

export async function TaskList({ tasks }: { tasks: TaskRow[] }) {
  const { t, locale } = await getT();
  const now = requestTime();
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => {
        const done = task.status === "done";
        const overdue = !done && task.due_at && new Date(task.due_at).getTime() < now;
        return (
          <li key={task.id} className="flex items-start gap-3 py-2.5">
            <form action={toggleTaskAction}>
              <input type="hidden" name="id" value={task.id} />
              <input type="hidden" name="done" value={done ? "0" : "1"} />
              <button type="submit" className="flex size-9 items-center justify-center rounded-full text-fg-2 hover:text-gold" aria-label={done ? t("tasks.reopen") : t("tasks.markDone")}>
                {done ? <CheckCircle2 className="size-5 text-success" aria-hidden /> : <Circle className="size-5" aria-hidden />}
              </button>
            </form>
            <div className="min-w-0 flex-1 pt-1.5">
              <p className={cn("text-sm", done && "text-fg-3 line-through")}>{task.title}</p>
              <div className="mt-1 flex flex-wrap gap-2 text-xs text-fg-3">
                {task.due_at && <span className={overdue ? "text-danger" : ""}>{formatDate(task.due_at, locale)}</span>}
                {task.priority === "high" && <Badge tone="warning">{t("tasks.priorities.high")}</Badge>}
                {task.audience === "client" && <Badge tone="info">{t("tasks.audienceClient")}</Badge>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
