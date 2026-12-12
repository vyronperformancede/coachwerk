import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { ClientTaskList } from "../task-list";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("tasks");

export default async function ClientTasksPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: open }, { data: done }] = await Promise.all([
    supabase.from("tasks").select("id, title, status, due_at").eq("client_id", clientId).eq("audience", "client").in("status", ["open", "in_progress"]).order("due_at", { nullsFirst: false }).limit(100),
    supabase.from("tasks").select("id, title, status, due_at").eq("client_id", clientId).eq("audience", "client").eq("status", "done").order("completed_at", { ascending: false }).limit(30),
  ]);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("client.tasksTitle")} description={t("client.tasksSubtitle")} />
      <Card>
        <CardHeader title={t("client.tasksOpen")} />
        <CardBody>{open?.length ? <ClientTaskList tasks={open} /> : <EmptyState title={t("client.noTasks")} />}</CardBody>
      </Card>
      <Card>
        <CardHeader title={t("client.tasksDone")} />
        <CardBody>{done?.length ? <ClientTaskList tasks={done} /> : <p className="text-sm text-fg-3">{t("client.noDoneTasks")}</p>}</CardBody>
      </Card>
    </div>
  );
}
