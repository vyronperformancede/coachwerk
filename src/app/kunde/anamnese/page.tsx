import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { AnamnesisView } from "@/components/clients/anamnesis-view";
import { AnamnesisForm } from "./form";
import { pageMetadata } from "@/lib/page-meta";
import { aiPlanOfferedToMe } from "@/server/ai-plan";

export const generateMetadata = () => pageMetadata("intakeForm");

export default async function AnamnesisPage({ searchParams }: PageProps<"/kunde/anamnese">) {
  const { clientId, membership } = await requireClient();
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: form }, { data: response }] = await Promise.all([
    supabase.from("onboarding_forms").select("enabled, intro, ask_restrictions").eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("onboarding_responses").select("*").eq("client_id", clientId).maybeSingle(),
  ]);
  const saved = sp.gespeichert === "1";
  // Hinweis auf den KI-Planentwurf nur, wenn der Coach ihn nutzt und noch keine Einwilligung vorliegt
  const { data: { user } } = await supabase.auth.getUser();
  const aiPlanHint = membership.kind !== "personal" && user && await aiPlanOfferedToMe(membership.organizationId)
    && !(await supabase.from("consent_records").select("id, consent_documents!inner(kind)").eq("user_id", user.id)
      .eq("consent_documents.kind", "ai_plan_draft").eq("granted", true).is("withdrawn_at", null).limit(1)).data?.length;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t("anamnesis.title")} description={t("anamnesis.subtitle", { org: membership.organizationName })} />
      {form?.intro && <p className="whitespace-pre-wrap text-sm text-fg-2">{form.intro}</p>}
      {saved && response ? (
        <>
          <Alert tone="success">{t("anamnesis.saved")}</Alert>
          <Card><CardHeader title={t("anamnesis.summary")} /><CardBody><AnamnesisView data={response} /></CardBody></Card>
        </>
      ) : form && !form.enabled && !response ? (
        <Alert tone="info">{t("anamnesis.disabled")}</Alert>
      ) : (
        <Card><CardBody><AnamnesisForm initial={response} askRestrictions={form?.ask_restrictions ?? true} /></CardBody></Card>
      )}
      {saved && aiPlanHint && (
        <Alert tone="info">{t("aiPlan.consent.anamnesisHint")}{" "}
          <Link href="/kunde/einstellungen#ki-planentwurf" className="text-gold underline underline-offset-2">{t("aiPlan.consent.anamnesisLink")}</Link>
        </Alert>
      )}
      {saved && response && <Link href="/kunde/anamnese" className="text-sm text-gold underline underline-offset-2">{t("anamnesis.edit")}</Link>}
    </div>
  );
}
