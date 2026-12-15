import Link from "next/link";
import { History, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { CONFIG_FIELD, type AutomationAction } from "@/lib/automations";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { AutomationToggle, QuietHoursForm } from "@/components/automations/automation-forms";
import { pageMetadata } from "@/lib/page-meta";
import { automationDisplayName } from "@/lib/automations/system-names";

export const generateMetadata = () => pageMetadata("automations");

export default async function AutomationsPage() {
  const { membership } = await requirePermission("automations.manage");
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: autos }, { data: settings }, features] = await Promise.all([
    supabase.from("automations").select("id, name, trigger, enabled, is_system, config, actions").eq("organization_id", membership.organizationId).order("is_system", { ascending: false }).order("created_at"),
    supabase.from("automation_settings").select("quiet_hours_enabled, quiet_start, quiet_end").eq("organization_id", membership.organizationId).maybeSingle(),
    loadOrgFeatures(membership.organizationId),
  ]);
  return (
    <>
      <PageHeader title={t("automations.title")} description={t("automations.subtitle")} actions={
        <>
          <ButtonLink href="/app/automatisierungen/protokoll" variant="secondary"><History className="size-4" aria-hidden />{t("automations.logLink")}</ButtonLink>
          {features.has("custom_automations") && <ButtonLink href="/app/automatisierungen/neu"><Plus className="size-4" aria-hidden />{t("automations.newAutomation")}</ButtonLink>}
        </>
      } />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <ul className="divide-y divide-line">
            {(autos ?? []).map((a) => {
              const cfg = CONFIG_FIELD[a.trigger];
              const actions = a.actions as unknown as AutomationAction[];
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <AutomationToggle id={a.id} enabled={a.enabled} label={automationDisplayName(a, t)} />
                  <Link href={`/app/automatisierungen/${a.id}`} className="min-w-0 flex-1 hover:text-gold">
                    <span className="block text-sm font-medium">{automationDisplayName(a, t)}</span>
                    <span className="block text-xs text-fg-3">
                      {t(`automations.triggers.${a.trigger}`)}
                      {cfg && ` · ${(a.config as Record<string, number>)[cfg.key] ?? cfg.default} ${t(`automations.config.${cfg.key}`)}`}
                      {" · "}{actions.map((x) => t(`automations.actions.${x.type}` as MessageKey)).join(", ")}
                    </span>
                  </Link>
                  <Badge tone={a.is_system ? "neutral" : "gold"}>{a.is_system ? t("automations.system") : t("automations.custom")}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="self-start">
          <CardHeader title={t("automations.quiet.title")} description={t("automations.quiet.text")} />
          <CardBody>
            <QuietHoursForm initial={{ enabled: settings?.quiet_hours_enabled ?? true, start: (settings?.quiet_start ?? "21:00").slice(0, 5), end: (settings?.quiet_end ?? "08:00").slice(0, 5) }} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
