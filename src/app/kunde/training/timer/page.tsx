import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { IntervalTimer } from "@/components/training/interval-timer";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("intervalTimer");

export default async function IntervalTimerPage() {
  await requireClient();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("workout.title")}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("trainingTools.timer.title")}</h1>
        <p className="text-sm text-fg-2">{t("trainingTools.timer.subtitle")}</p>
      </div>
      <IntervalTimer />
    </div>
  );
}
