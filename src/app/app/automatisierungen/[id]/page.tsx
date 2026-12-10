import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import type { AutomationAction } from "@/lib/automations";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { AutomationForm } from "@/components/automations/automation-forms";

export const metadata: Metadata = { title: "Automatisierung" };

export default async function AutomationPage({ params, searchParams }: PageProps<"/app/automatisierungen/[id]">) {
  await requirePermission("automations.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sp = await searchParams;
  const { t } = await getT();
  const { data: a } = await (await createClient()).from("automations").select("id, name, trigger, enabled, is_system, config, actions").eq("id", id).maybeSingle();
  if (!a) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/app/automatisierungen" className="inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("automations.title")}</Link>
      <PageHeader title={a.name} description={t(`automations.triggers.${a.trigger}`)} />
      {sp.gespeichert === "1" && <Alert tone="success">{t("automations.saved")}</Alert>}
      <Card><CardBody>
        <AutomationForm initial={{ id: a.id, name: a.name, trigger: a.trigger, enabled: a.enabled, isSystem: a.is_system, config: a.config as Record<string, number>, actions: a.actions as unknown as AutomationAction[] }} />
      </CardBody></Card>
    </div>
  );
}
