import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOutline } from "@/server/courses";
import type { QuizQuestion } from "@/lib/courses";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { buttonClasses } from "@/components/ui/button";
import { completeLessonAction, submitQuizAction } from "../../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("lesson");

export default async function ClientLessonPage({ params }: PageProps<"/kunde/kurse/[id]/[lesson]">) {
  const { id, lesson: lessonId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(lessonId)) notFound();
  await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  // RLS liefert die Lektion nur, wenn sie freigeschaltet ist
  const { data: lesson } = await supabase.from("course_lessons").select("id, course_id, title, body, quiz, pass_percent, library_item_id").eq("id", lessonId).eq("course_id", id).maybeSingle();
  if (!lesson) redirect(`/kunde/kurse/${id}`);
  const [outline, { data: item }] = await Promise.all([
    loadOutline(id),
    lesson.library_item_id ? supabase.from("library_items").select("id, title, kind").eq("id", lesson.library_item_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const idx = outline.lessons.findIndex((l) => l.lesson_id === lessonId);
  const current = outline.lessons[idx];
  const next = outline.lessons.slice(idx + 1).find((l) => !l.completed);
  const quiz = lesson.quiz as QuizQuestion[] | null;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/kunde/kurse/${id}`} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("courses.outline")}</Link>
      <PageHeader title={lesson.title} actions={current?.completed ? <Badge tone="success">{t("courses.done")}</Badge> : undefined} />
      {lesson.body && <div className="whitespace-pre-line break-words leading-relaxed text-fg-2">{lesson.body}</div>}
      {lesson.library_item_id && (
        item
          ? <Link href={`/kunde/dokumente/${item.id}`} className={buttonClasses("secondary")}><ExternalLink className="size-4" aria-hidden />{item.title} ({t(`library.kinds.${item.kind}` as MessageKey)})</Link>
          : <Alert>{t("courses.mediaLater")}</Alert>
      )}
      {quiz ? (
        <Card>
          <CardHeader title={t("courses.quiz")} description={t("courses.passNeeded", { p: lesson.pass_percent })} />
          <CardBody>
            <ActionForm action={submitQuizAction} submitLabel={t("courses.submitQuiz")} hidden={{ course: id, lesson: lesson.id, count: String(quiz.length) }}>
              {quiz.map((q, i) => (
                <fieldset key={i} className="space-y-1">
                  <legend className="text-sm font-medium">{i + 1}. {q.question}</legend>
                  {q.options.map((o, j) => (
                    <label key={j} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-fg-2">
                      <input type="checkbox" name={`q${i}`} value={j} className="size-4 accent-[var(--cw-accent)]" />{o}
                    </label>
                  ))}
                </fieldset>
              ))}
              <p className="text-xs text-fg-3">{t("courses.quizMulti")}</p>
            </ActionForm>
            {current?.completed && next && <Link href={`/kunde/kurse/${id}/${next.lesson_id}`} className={`${buttonClasses("secondary")} mt-3`}>{t("courses.next")}</Link>}
          </CardBody>
        </Card>
      ) : current?.completed ? (
        next ? <Link href={`/kunde/kurse/${id}/${next.lesson_id}`} className={buttonClasses()}>{t("courses.next")}</Link> : <Link href={`/kunde/kurse/${id}`} className={buttonClasses()}>{t("courses.backToCourse")}</Link>
      ) : (
        <ActionForm action={completeLessonAction} submitLabel={t("courses.markDone")} hidden={{ course: id, lesson: lesson.id, next: next?.lesson_id ?? "" }} />
      )}
    </div>
  );
}
