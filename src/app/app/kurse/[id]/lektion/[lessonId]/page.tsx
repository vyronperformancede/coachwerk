import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { quizToText, type QuizQuestion } from "@/lib/courses";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { deleteLessonAction, saveLessonAction } from "../../../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("lesson");

export default async function LessonEditorPage({ params, searchParams }: PageProps<"/app/kurse/[id]/lektion/[lessonId]">) {
  const { id, lessonId } = await params;
  const sp = await searchParams;
  const { membership } = await requirePermission("library.manage");
  const { t } = await getT();
  const supabase = await createClient();
  const isNew = lessonId === "neu";
  const [{ data: course }, { data: modules }, { data: lessons }, { data: items }] = await Promise.all([
    supabase.from("courses").select("id, title").eq("id", id).eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("course_modules").select("id, title").eq("course_id", id).order("position").order("created_at"),
    supabase.from("course_lessons").select("id, title, module_id, position, body, library_item_id, prerequisite_lesson_id, quiz, pass_percent").eq("course_id", id).order("position"),
    supabase.from("library_items").select("id, title, kind, audience").eq("organization_id", membership.organizationId).in("kind", ["file", "video", "link"]).neq("status", "archived").order("title").limit(300),
  ]);
  if (!course) notFound();
  const lesson = isNew ? null : (lessons ?? []).find((l) => l.id === lessonId);
  if (!isNew && !lesson) notFound();
  const { data: key } = lesson?.quiz ? await supabase.from("course_quiz_keys").select("answers").eq("lesson_id", lesson.id).maybeSingle() : { data: null };
  const moduleId = lesson?.module_id ?? (typeof sp.modul === "string" ? sp.modul : modules?.[0]?.id ?? "");
  const siblings = (lessons ?? []).filter((l) => l.module_id === moduleId);
  const selectedItem = (items ?? []).find((i) => i.id === lesson?.library_item_id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/app/kurse/${id}`} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{course.title}</Link>
      <PageHeader title={lesson?.title ?? t("courses.newLesson")} />
      <Card>
        <CardHeader title={t("courses.lessonContent")} />
        <CardBody>
          <ActionForm action={saveLessonAction} submitLabel={t("common.save")} hidden={{ course: id, id: lesson?.id ?? "" }}>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2"><Field label={t("courses.fields.lessonTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={lesson?.title ?? ""} />}</Field></div>
              <Field label={t("courses.fields.position")}>{(p) => <Input {...p} name="position" type="number" min={0} max={999} defaultValue={lesson?.position ?? siblings.length} />}</Field>
            </div>
            <Field label={t("courses.fields.module")}>{(p) => <Select {...p} name="module_id" defaultValue={moduleId}>{(modules ?? []).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select>}</Field>
            <Field label={t("courses.fields.body")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="body" rows={8} maxLength={50000} defaultValue={lesson?.body ?? ""} />}</Field>
            <Field label={t("courses.fields.media")} hint={t("courses.fields.mediaHint")} optionalLabel={t("common.optional")}>{(p) => (
              <Select {...p} name="library_item_id" defaultValue={lesson?.library_item_id ?? ""}>
                <option value="">{t("courses.fields.noMedia")}</option>
                {(items ?? []).map((i) => <option key={i.id} value={i.id}>{i.title} ({t(`library.kinds.${i.kind}` as MessageKey)})</option>)}
              </Select>
            )}</Field>
            {selectedItem?.audience === "all_clients" && <Alert tone="warning">{t("courses.mediaPublic")}</Alert>}
            <Field label={t("courses.fields.prerequisite")} optionalLabel={t("common.optional")}>{(p) => (
              <Select {...p} name="prerequisite_lesson_id" defaultValue={lesson?.prerequisite_lesson_id ?? ""}>
                <option value="">{t("courses.fields.noPrerequisite")}</option>
                {(lessons ?? []).filter((l) => l.id !== lesson?.id).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </Select>
            )}</Field>
            <Field label={t("courses.fields.quiz")} hint={t("courses.fields.quizHint")} optionalLabel={t("common.optional")}>{(p) => (
              <Textarea {...p} name="quiz" rows={8} className="font-mono" placeholder={t("courses.fields.quizPlaceholder")}
                defaultValue={quizToText(lesson?.quiz as QuizQuestion[] | null, key?.answers as number[][] | null)} />
            )}</Field>
            <Field label={t("courses.fields.passPercent")}>{(p) => <Input {...p} name="pass_percent" type="number" min={1} max={100} defaultValue={lesson?.pass_percent ?? 70} />}</Field>
          </ActionForm>
        </CardBody>
      </Card>
      {lesson && (
        <form action={deleteLessonAction}><input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={lesson.id} />
          <Button type="submit" variant="danger" size="sm">{t("courses.deleteLesson")}</Button></form>
      )}
    </div>
  );
}
