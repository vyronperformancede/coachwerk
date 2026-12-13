import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadCancelState } from "@/server/subscription-pause";
import { cancelOptions, RETENTION_PERCENT_OFF } from "@/lib/cancel-flow";
import { PageHeader } from "@/components/ui/feedback";
import { CancelFlow } from "@/components/billing/cancel-flow";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("cancelSubscription");

/** Nutzer-Abo (Selbst-Tracker) kündigen, pausieren oder Rückhol-Angebot annehmen. */
export default async function PersonalCancelPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const { t } = await getT();
  const s = await loadCancelState(membership.organizationId);
  const options = s ? cancelOptions(s.state) : { canCancel: false, canPause: false, canDiscount: false, canResume: false };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("loyalty.cancel.title")} />
      <CancelFlow audience="personal" options={options} periodEnd={s?.periodEnd ?? null} pausedUntil={s?.state.status === "paused" ? s.state.pauseUntil : null}
        percent={RETENTION_PERCENT_OFF} backHref="/kunde/abo" planHref="/kunde/abo#tarife" />
    </div>
  );
}
