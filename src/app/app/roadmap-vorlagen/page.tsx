import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import type { TemplateItem } from "@/lib/roadmap";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/feedback";
import { deleteRoadmapTemplateAction } from "../kunden/[id]/roadmap/actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("roadmapTemplates");

export default async function RoadmapTemplatesPage() {
  await requireStaff();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("roadmap_templates").select("id, name, description, items").order("name");
  return (
    <>
      <PageHeader title={t("roadmap.templatesTitle")} description={t("roadmap.templatesSubtitle")} />
      {!data?.length ? <EmptyState title={t("roadmap.noTemplates")} text={t("roadmap.templatesHowTo")} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.map((tpl) => (
            <Card key={tpl.id}>
              <CardHeader title={tpl.name} description={tpl.description ?? undefined}
                action={<form action={deleteRoadmapTemplateAction}><input type="hidden" name="id" value={tpl.id} /><button type="submit" className="text-sm text-fg-2 hover:text-danger">{t("common.delete")}</button></form>} />
              <CardBody>
                <ul className="space-y-1 text-sm">
                  {(tpl.items as unknown as TemplateItem[]).map((i, idx) => (
                    <li key={idx} className="flex justify-between gap-2"><span>{i.title} <span className="text-xs text-fg-3">· {t(`roadmap.kinds.${i.kind}` as MessageKey)}</span></span>
                      <span className="tabular-nums text-fg-3">{t("roadmap.dayOffset", { day: i.offset_days + 1 })}{i.duration_days != null ? ` · ${t("roadmap.duration", { days: i.duration_days + 1 })}` : ""}</span></li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
