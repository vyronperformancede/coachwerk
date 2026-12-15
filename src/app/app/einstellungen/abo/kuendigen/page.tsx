import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { loadCancelState } from "@/server/subscription-pause";
import { cancelOptions, RETENTION_PERCENT_OFF } from "@/lib/cancel-flow";
import { PageHeader } from "@/components/ui/feedback";
import { CancelFlow } from "@/components/billing/cancel-flow";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("cancelSubscription");

/** A-I-1-Abo der Organisation kündigen, pausieren oder Rückhol-Angebot annehmen. */
export default async function CoachCancelPage() {
  const { membership } = await requirePermission("billing.manage");
  const { t } = await getT();
  const s = await loadCancelState(membership.organizationId);
  const options = s ? cancelOptions(s.state) : { canCancel: false, canPause: false, canDiscount: false, canResume: false };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("loyalty.cancel.title")} />
      <CancelFlow audience="coach" options={options} periodEnd={s?.periodEnd ?? null} pausedUntil={s?.state.status === "paused" ? s.state.pauseUntil : null}
        percent={RETENTION_PERCENT_OFF} backHref="/app/einstellungen/abo" planHref="/app/einstellungen/abo#tarife" />
    </div>
  );
}
