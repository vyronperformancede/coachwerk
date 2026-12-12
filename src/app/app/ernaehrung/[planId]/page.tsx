import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadNutritionStructure } from "@/server/nutrition";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { archiveNutritionPlanAction, createNutritionDraftAction, duplicateNutritionPlanAction } from "../actions";
import { NutritionBuilder } from "./builder";
import { PlanView } from "./plan-view";
import { ShoppingList } from "./shopping-list";
import { PlanMetaForm } from "./meta-form";
import { PublishForm } from "./publish-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutritionPlan");

export default async function NutritionPlanPage({ params, searchParams }: PageProps<"/app/ernaehrung/[planId]">) {
  const { planId } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(planId).success) notFound();
  const { permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: plan } = await supabase.from("nutrition_plans").select("id, name, description, is_template, archived_at, clients(first_name, last_name)").eq("id", planId).maybeSingle();
  if (!plan) notFound();
  const [{ data: versions }, { data: assignments }] = await Promise.all([
    supabase.from("nutrition_plan_versions").select("id, version, status, effective_from, change_note").eq("plan_id", planId).order("version", { ascending: false }),
    supabase.from("nutrition_assignments").select("id, clients(id, first_name, last_name)").eq("plan_id", planId).in("status", ["scheduled", "active"]),
  ]);
  const all = versions ?? [];
  const draft = all.find((v) => v.status === "draft");
  const current = (typeof sp.version === "string" ? all.find((v) => v.id === sp.version) : undefined) ?? draft ?? all[0];
  const canManage = permissions.has("nutrition.manage");
  const editable = canManage && current?.status === "draft" && !plan.archived_at;
  const days = current ? await loadNutritionStructure(current.id) : [];
  const latestPublished = all.find((v) => v.status === "published");

  return (
    <>
      <Link href="/app/ernaehrung" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutrition.title")}</Link>
      <PageHeader
        title={plan.name}
        description={plan.clients ? `${plan.clients.first_name} ${plan.clients.last_name ?? ""}` : plan.is_template ? t("nutrition.templates") : undefined}
        actions={
          <>
            {current && <Link href={`/app/ernaehrung/${plan.id}/druck?version=${current.id}`} target="_blank" className={buttonClasses("secondary")}><Printer className="size-4" aria-hidden />{t("training.editor.print")}</Link>}
            {canManage && (
              <form action={duplicateNutritionPlanAction}><input type="hidden" name="planId" value={plan.id} /><Button type="submit" variant="secondary">{t("training.editor.duplicate")}</Button></form>
            )}
            {canManage && !plan.is_template && (
              <form action={duplicateNutritionPlanAction}><input type="hidden" name="planId" value={plan.id} /><input type="hidden" name="template" value="1" /><Button type="submit" variant="secondary">{t("training.editor.saveAsTemplate")}</Button></form>
            )}
          </>
        }
      />
      {sp.vorlage && <Alert tone="success" className="mb-4">{t("templateLibrary.imported")}</Alert>}
      {sp.published && <Alert tone="success" className="mb-4">{t("training.editor.published", { version: latestPublished?.version ?? 1 })}</Alert>}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          {current && editable ? <NutritionBuilder versionId={current.id} initial={days} /> : (
            <>
              {canManage && current?.status !== "draft" && (
                <Alert tone="info">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{t("training.editor.readOnly")}</span>
                    {draft ? <Link href={`/app/ernaehrung/${plan.id}`} className={buttonClasses("primary", "sm")}>{t("training.editor.draft")}</Link> : (
                      <form action={createNutritionDraftAction}><input type="hidden" name="planId" value={plan.id} /><Button type="submit" size="sm">{t("training.editor.newDraft")}</Button></form>
                    )}
                  </div>
                </Alert>
              )}
              <PlanView days={days} />
            </>
          )}
          <ShoppingList days={days} />
        </div>
        <aside className="space-y-4">
          {editable && current && <PublishForm versionId={current.id} planId={plan.id} defaultDate={new Date().toISOString().slice(0, 10)} />}
          <Card>
            <CardHeader title={t("training.editor.versions")} />
            <CardBody>
              <ul className="space-y-1">
                {all.map((v) => (
                  <li key={v.id}>
                    <Link href={`/app/ernaehrung/${plan.id}?version=${v.id}`} aria-current={v.id === current?.id ? "page" : undefined}
                      className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-2 aria-[current=page]:bg-surface-2">
                      <span>{t("training.editor.version", { version: v.version })}</span>
                      {v.status === "draft" ? <Badge tone="warning">{t("training.editor.draft")}</Badge> : <span className="text-xs text-fg-3">{t("training.editor.publishedOn", { date: formatDate(v.effective_from!, locale) })}</span>}
                    </Link>
                    {v.change_note && <p className="px-2 pb-1 text-xs text-fg-3">{v.change_note}</p>}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {!!assignments?.length && (
            <Card>
              <CardHeader title={t("training.assign.clients")} />
              <CardBody>
                <ul className="space-y-1 text-sm">{assignments.map((a) => a.clients && <li key={a.id}><Link href={`/app/kunden/${a.clients.id}`} className="inline-flex min-h-11 items-center hover:text-gold">{a.clients.first_name} {a.clients.last_name}</Link></li>)}</ul>
              </CardBody>
            </Card>
          )}
          {canManage && (
            <Card>
              <CardHeader title={t("training.editor.settings")} />
              <CardBody className="space-y-4">
                <PlanMetaForm id={plan.id} name={plan.name} description={plan.description ?? ""} />
                <form action={archiveNutritionPlanAction}><input type="hidden" name="planId" value={plan.id} /><Button type="submit" variant="danger" size="sm">{t("common.archive")}</Button></form>
              </CardBody>
            </Card>
          )}
        </aside>
      </div>
      <p className="mt-6 text-xs text-fg-3">{t("nutrition.disclaimer")} {t("nutrition.offAttribution")}</p>
    </>
  );
}
