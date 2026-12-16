import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { aiPlanStatus, loadPlanClientData } from "@/server/ai-plan";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { AnamnesisView } from "@/components/clients/anamnesis-view";
import { AiPlanActivateForm, AiPlanDraftPanel } from "@/components/ai/plan-draft";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("aiPlan");
// Ein Entwurf dauert je nach Umfang bis zu einer Minute
export const maxDuration = 180;

export default async function ClientAiPlanPage({ params }: PageProps<"/app/kunden/[id]/ki-plan">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { permissions } = await requireStaff();
  const canTraining = permissions.has("training.manage");
  const canNutrition = permissions.has("nutrition.manage");
  if (!canTraining && !canNutrition) notFound();
  const { t } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const state = await aiPlanStatus(id);
  if (state === "off" || state === "trial") notFound();
  const name = `${client.first_name} ${client.last_name ?? ""}`.trim();
  const today = isoDateInTz(new Date(requestTime()));
  const [loaded, { data: anamnesis }] = await Promise.all([
    loadPlanClientData(id, today),
    supabase.from("onboarding_responses").select("*").eq("client_id", id).maybeSingle(),
  ]);
  const d = loaded?.data;
  const body = d ? [d.age != null ? t("aiPlan.source.age", { age: d.age }) : null, d.weightKg != null ? `${d.weightKg} kg` : null, d.heightCm != null ? `${d.heightCm} cm` : null].filter(Boolean).join(" · ") : "";
  const ready = state === "ready" && Boolean(loaded && (loaded.hasAnamnesis || loaded.data.goals));
  const mode = canTraining && canNutrition ? "both" : canTraining ? "training" : "nutrition";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={`/app/kunden/${id}`} className="inline-block text-sm text-fg-2 hover:text-fg">← {name}</Link>
      <PageHeader title={t("aiPlan.title")} description={t("aiPlan.intro", { name: client.first_name })} />
      {state === "org_disabled" && (
        <Card><CardHeader title={t("aiPlan.status.orgDisabled")} /><CardBody className="space-y-3">
          {permissions.has("organization.manage")
            ? <><p className="text-sm text-fg-2">{t("aiPlan.activate.notes")}</p><AiPlanActivateForm enabled={false} clientId={id} /></>
            : <p className="text-sm text-fg-2">{t("aiPlan.status.orgDisabledMember")}</p>}
        </CardBody></Card>
      )}
      {state === "not_linked" && <Alert tone="info">{t("aiPlan.status.notLinked", { name: client.first_name })}</Alert>}
      {state === "no_consent" && <Alert tone="info">{t("aiPlan.status.noConsent", { name: client.first_name })}</Alert>}
      <Card>
        <CardHeader title={t("aiPlan.source.title")} description={body ? `${t("aiPlan.source.body")}: ${body}` : undefined} />
        <CardBody className="space-y-3">
          {!anamnesis && <Alert tone="warning">{t("aiPlan.source.empty", { name: client.first_name })}</Alert>}
          {anamnesis && <AnamnesisView data={anamnesis} />}
          {d?.restrictionsWithheld && <Alert tone="warning">{t("aiPlan.source.restrictionsWithheld")}</Alert>}
        </CardBody>
      </Card>
      {ready && d && (
        <AiPlanDraftPanel clientId={id} firstName={client.first_name} defaultMode={mode} allowTraining={canTraining} allowNutrition={canNutrition}
          defaultDays={Math.min(6, Math.max(2, d.trainingDays ?? 3))} />
      )}
      <p className="text-xs text-fg-3">{t("aiPlan.privacy")}</p>
    </div>
  );
}
