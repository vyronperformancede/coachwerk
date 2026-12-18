import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadCoachFinderList, loadCoachFinderStatus } from "@/server/marketplace";
import { siteAssetUrl } from "@/lib/site";
import { pageMetadata } from "@/lib/page-meta";
import { PageHeader } from "@/components/ui/feedback";
import { CoachQuiz, type QuizCoach } from "./coach-quiz";

export const generateMetadata = () => pageMetadata("coachQuiz");

/** Coach-Matching-Quiz in „Coach finden“: gleiche Freigaben wie die Liste; Auswertung im Browser, nichts wird gespeichert. */
export default async function CoachQuizPage() {
  const { membership } = await requireClient();
  if (membership.kind !== "personal") redirect("/kunde");
  const status = await loadCoachFinderStatus();
  if (!status.available || !status.entitled) redirect("/kunde/coach-finden");
  const { t } = await getT();
  const list = await loadCoachFinderList();
  const coaches: QuizCoach[] = list.map((l) => ({
    organizationId: l.organizationId, name: l.name, city: l.city, headline: l.headline, bio: l.bio, focusAreas: l.focusAreas,
    languages: l.languages, formats: l.formats, locationText: l.locationText, priceFrom: l.priceFrom ?? null,
    ratingAvg: l.ratingAvg ?? null, photoUrl: siteAssetUrl(l.photoPath),
  }));
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/coach-finden" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("marketplace.finder.back")}
      </Link>
      <PageHeader title={t("together.quiz.title")} description={t("together.quiz.lead")} />
      <CoachQuiz coaches={coaches} />
    </div>
  );
}
