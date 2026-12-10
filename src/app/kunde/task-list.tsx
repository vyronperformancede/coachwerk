import { CheckCircle2, Circle } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { cn } from "@/components/ui/cn";
import { toggleOwnTaskAction } from "./actions";

export async function ClientTaskList({ tasks }: { tasks: { id: string; title: string; status: string; due_at: string | null }[] }) {
  const { t, locale } = await getT();
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => {
        const done = task.status === "done";
        return (
          <li key={task.id}>
            <form action={toggleOwnTaskAction} className="flex items-center gap-3 py-1">
              <input type="hidden" name="id" value={task.id} />
              <input type="hidden" name="done" value={done ? "0" : "1"} />
              <button type="submit" className="flex min-h-12 flex-1 items-center gap-3 text-left" aria-label={done ? t("tasks.reopen") : t("tasks.markDone")}>
                {done ? <CheckCircle2 className="size-6 shrink-0 text-success" aria-hidden /> : <Circle className="size-6 shrink-0 text-fg-2" aria-hidden />}
                <span className="min-w-0">
                  <span className={cn("block text-sm", done && "text-fg-3 line-through")}>{task.title}</span>
                  {task.due_at && <span className="text-xs text-fg-3">{formatDate(task.due_at, locale)}</span>}
                </span>
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
