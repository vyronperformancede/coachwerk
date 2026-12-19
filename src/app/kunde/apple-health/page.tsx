import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { recoveryModuleEnabled } from "@/server/recovery";
import { PageHeader } from "@/components/ui/feedback";
import { HealthSyncPanel } from "@/components/native/health-sync-panel";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("appleHealth");

/** Apple Health in der iPhone-App: Schritte, Gewicht, Workouts und Erholung automatisch übernehmen. */
export default async function AppleHealthPage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const recoveryOn = (await recoveryModuleEnabled())
    && !!(await supabase.from("recovery_settings").select("client_id").eq("client_id", clientId).maybeSingle()).data;
  return (
    <>
      <PageHeader title={t("healthSync.title")} description={t("healthSync.lead")} />
      <div className="max-w-2xl">
        <HealthSyncPanel recoveryOn={recoveryOn} />
      </div>
    </>
  );
}
