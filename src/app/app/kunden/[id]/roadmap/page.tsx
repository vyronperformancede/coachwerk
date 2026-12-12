import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadRoadmap } from "@/server/roadmap";
import { loadOrgTz } from "@/server/calendar";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { RoadmapList, RoadmapTimeline } from "@/components/roadmap/timeline";
import { AddRoadmapItemForm, ApplyTemplateForm, SaveTemplateForm } from "./forms";
import { deleteRoadmapItemAction, setRoadmapStatusAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("roadmap");

export default async function ClientRoadmapPage({ params }: PageProps<"/app/kunden/[id]/roadmap">) {
  const { membership, permissions } = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const today = isoDateInTz(new Date(requestTime()), await loadOrgTz(membership.organizationId));
  const canEdit = permissions.has("training.manage") || permissions.has("nutrition.manage") || permissions.has("checkins.manage");
  const [{ entries }, { data: templates }, { data: library }, { data: programs }, { data: plans }] = await Promise.all([
    loadRoadmap(id, "coach"),
    supabase.from("roadmap_templates").select("id, name").order("name"),
    supabase.from("library_items").select("id, title").eq("status", "published").order("title").limit(300),
    supabase.from("workout_programs").select("id, name").is("archived_at", null).or(`client_id.eq.${id},client_id.is.null`).order("name").limit(300),
    supabase.from("nutrition_plans").select("id, name").is("archived_at", null).order("name").limit(300),
  ]);
  const name = `${client.first_name} ${client.last_name}`.trim();
  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {name}</Link>
      <PageHeader title={t("roadmap.title", { name })} description={t("roadmap.subtitle")}
        actions={<a href={`/app/kunden/${id}/roadmap/ics`} className={buttonClasses("secondary", "sm")}>{t("roadmap.ics")}</a>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <RoadmapTimeline entries={entries} today={today} />
          <Card>
            <CardHeader title={t("roadmap.list")} description={t("roadmap.listHint")} />
            <RoadmapList entries={entries} actions={canEdit ? (e) => e.source === "roadmap" ? (
              <span className="flex gap-1">
                {(["done", "skipped", "planned"] as const).filter((s) => s !== e.status).map((s) => (
                  <form key={s} action={setRoadmapStatusAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="clientId" value={id} /><input type="hidden" name="status" value={s} />
                    <button type="submit" className="min-h-8 rounded px-2 text-xs text-fg-2 hover:text-fg">{t(`roadmap.mark.${s}`)}</button></form>
                ))}
                <form action={deleteRoadmapItemAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="clientId" value={id} />
                  <button type="submit" className="min-h-8 rounded px-2 text-xs text-fg-2 hover:text-danger">{t("common.delete")}</button></form>
              </span>
            ) : null : undefined} />
          </Card>
        </div>
        {canEdit && (
          <div className="space-y-4">
            <Card><CardHeader title={t("roadmap.addTitle")} /><CardBody>
              <AddRoadmapItemForm clientId={id} today={today} library={library ?? []} programs={programs ?? []} plans={plans ?? []} />
            </CardBody></Card>
            <Card><CardHeader title={t("roadmap.templates")} action={<Link href="/app/roadmap-vorlagen" className="text-sm text-gold hover:underline">{t("roadmap.manage")}</Link>} /><CardBody className="space-y-6">
              <ApplyTemplateForm clientId={id} templates={templates ?? []} today={today} />
              <SaveTemplateForm clientId={id} />
            </CardBody></Card>
          </div>
        )}
      </div>
    </>
  );
}
