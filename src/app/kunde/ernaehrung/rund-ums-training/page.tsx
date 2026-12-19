import Link from "next/link";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { getLocale, getT } from "@/i18n/server";
import { requireNutritionClient } from "@/server/nutri-gate";
import { loadTrainingNutrition } from "@/server/s-nutrition";
import { isoDateInTz } from "@/server/training";
import { hhmm } from "@/lib/nutrition/s2";
import { pageMetadata } from "@/lib/page-meta";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { TrainingWindowTimeline } from "@/components/s-nutrition/training-window";

export const generateMetadata = () => pageMetadata("trainingNutrition");

export default async function TrainingNutritionPage() {
  const { clientId } = await requireNutritionClient();
  const [{ t }, locale] = await Promise.all([getT(), getLocale()]);
  const today = isoDateInTz(new Date());
  const data = await loadTrainingNutrition(clientId, today);
  const next = data.next;
  const time = next ? hhmm(next.window.start) : "";
  const title = !next ? "" : next.offset === 0 ? t("sNutrition.window.today", { time }) : next.offset === 1 ? t("sNutrition.window.tomorrow", { time })
    : t("sNutrition.window.onDay", { time, day: new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${next.date}T12:00:00Z`)) });
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung/werkzeuge" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutriTools.hub.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("sNutrition.window.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("sNutrition.window.lead")}</p>
      </div>
      {!data.hasSchedule ? (
        <EmptyState icon={<CalendarClock className="size-6" aria-hidden />} title={t("sNutrition.window.title")} text={t("sNutrition.window.noSchedule")}
          action={<ButtonLink href="/kunde/training/zeiten">{t("sNutrition.window.setSchedule")}</ButtonLink>} />
      ) : !next ? (
        <Card><CardBody><p className="text-sm text-fg-2">{t("sNutrition.window.noDay")}</p></CardBody></Card>
      ) : (
        <Card data-testid="training-window">
          <CardHeader title={title} description={data.weightKg ? t("sNutrition.window.basis", { kg: Math.round(data.weightKg) }) : t("sNutrition.window.basisDefault")} />
          <CardBody className="space-y-4 pl-8">
            <TrainingWindowTimeline w={next.window} t={t} />
            <p className="text-xs text-fg-3">{t("sNutrition.window.hint")}</p>
            <Link href="/kunde/training/zeiten" className="inline-flex min-h-11 items-center text-sm text-gold hover:underline">{t("sNutrition.window.setSchedule")}</Link>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
