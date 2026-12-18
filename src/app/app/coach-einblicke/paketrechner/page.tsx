import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireStaff } from "@/server/auth";
import { loadRealMinutes } from "@/server/package-price";
import { PageHeader } from "@/components/ui/feedback";
import { PriceCalculator } from "@/components/coach-tools/price-calculator";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("packagePrice");

export default async function PackagePricePage() {
  const { user, membership } = await requireStaff();
  const { t } = await getT();
  const real = await loadRealMinutes(user.id, membership.memberId).catch(() => null);
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/app/coach-einblicke" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden />{t("smart.coach.title")}
      </Link>
      <PageHeader title={t("coachTools.price.title")} description={t("coachTools.price.lead")} />
      <PriceCalculator realMinutes={real} />
    </div>
  );
}
