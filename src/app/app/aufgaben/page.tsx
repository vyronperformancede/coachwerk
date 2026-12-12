import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { TaskList } from "@/components/tasks/task-list";
import { NewTaskForm } from "@/components/tasks/new-task-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("tasks");

export default async function TasksPage() {
  const { membership } = await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: tasks } = await supabase.from("tasks")
    .select("id, title, status, due_at, priority, audience")
    .eq("organization_id", membership.organizationId).eq("audience", "team")
    .in("status", ["open", "in_progress"]).order("due_at", { nullsFirst: false }).limit(200);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("tasks.title")} />
      <div className="grid gap-6 md:grid-cols-[1fr_280px]">
        <Card><CardBody>{tasks?.length ? <TaskList tasks={tasks} /> : <EmptyState title={t("tasks.empty")} />}</CardBody></Card>
        <Card className="h-fit"><CardBody><NewTaskForm /></CardBody></Card>
      </div>
    </div>
  );
}
