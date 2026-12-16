import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { loadSite, loadSiteQuiz } from "@/server/site";
import { QuizFlow } from "@/components/lead-quiz/quiz-flow";

export async function generateMetadata({ params }: PageProps<"/coach/[slug]/quiz">): Promise<Metadata> {
  const { slug } = await params;
  const site = await loadSite(slug);
  if (!site) return {};
  const quiz = await loadSiteQuiz(slug, site);
  if (!quiz) return {};
  const { t } = await getT();
  const title = `${quiz.headline || t("leadQuiz.defaultHeadline")} · ${site.name}`;
  return {
    title: { absolute: title }, description: quiz.intro || t("leadQuiz.defaultIntro"),
    robots: site.noindex || site.draft ? { index: false, follow: false } : undefined,
    alternates: { canonical: `/coach/${slug}/quiz` },
  };
}

/** Öffentliches Lead-Quiz der Coach-Website: 6 Fragen, sofortige Plan-Vorschau, optional Anfrage an den Coach. */
export default async function CoachQuizPage({ params }: PageProps<"/coach/[slug]/quiz">) {
  const { slug } = await params;
  const site = await loadSite(slug);
  if (!site) notFound();
  const quiz = await loadSiteQuiz(slug, site);
  if (!quiz) notFound();
  const { t } = await getT();
  return (
    <QuizFlow slug={slug} coach={site.name} draft={site.draft}
      headline={quiz.headline || t("leadQuiz.defaultHeadline")} intro={quiz.intro || t("leadQuiz.defaultIntro")} />
  );
}
