import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requestTime } from "@/lib/time";
import type { Entitlements } from "@/server/billing";
import { Alert } from "@/components/ui/feedback";

const TRIAL_WARN_DAYS = 7;

/** Hinweis auf Testphase, abgelaufenes oder inaktives Abo. Daten bleiben immer erhalten. */
export async function SubscriptionBanner({ ent, canManage }: { ent: Entitlements; canManage: boolean }) {
  const { t, locale } = await getT();
  let tone: "info" | "warning" | "danger" = "info";
  let text: string | null = null;
  if (ent.status === "trialing" && ent.active && ent.trialEnd) {
    const daysLeft = (new Date(ent.trialEnd).getTime() - requestTime()) / 86_400_000;
    if (daysLeft <= TRIAL_WARN_DAYS) text = t("billing.banner.trial", { date: formatDate(ent.trialEnd, locale) });
  } else if (ent.status === "expired") { tone = "danger"; text = t("billing.banner.expired"); }
  else if (ent.status === "past_due") { tone = "warning"; text = t("billing.banner.pastDue"); }
  else if (!ent.active) { tone = "danger"; text = t("billing.banner.inactive"); }
  if (!text) return null;
  return (
    <Alert tone={tone} className="mb-6 print:hidden">
      <span>{text}</span>
      {canManage && <> <Link href="/app/einstellungen/abo" className="font-medium text-gold hover:underline">{t("billing.banner.action")}</Link></>}
    </Alert>
  );
}
