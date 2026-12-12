import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { periodFor } from "@/server/reporting";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { CreateReportForm } from "../forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("createReport");

export default async function NewReportPage({ searchParams }: PageProps<"/app/berichte/neu">) {
  const { membership } = await requirePermission("progress.view");
  const sp = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: clients }, { data: templates }, period] = await Promise.all([
    supabase.from("clients").select("id, first_name, last_name").in("status", ["active", "paused", "onboarding"]).order("first_name").limit(1000),
    supabase.from("report_templates").select("id, name").is("archived_at", null).order("name"),
    periodFor(membership.organizationId, { zeitraum: "7" }, "7"),
  ]);
  return (
    <>
      <Link href="/app/berichte" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("weeklyReports.title")}</Link>
      <PageHeader title={t("weeklyReports.new")} description={t("weeklyReports.newHint")} />
      <Card className="max-w-xl"><CardBody>
        <CreateReportForm clients={(clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`.trim() }))} templates={templates ?? []}
          defaults={{ clientId: typeof sp.kunde === "string" ? sp.kunde : undefined, from: period.from, to: period.to, title: t("weeklyReports.defaultName") }} />
      </CardBody></Card>
    </>
  );
}
