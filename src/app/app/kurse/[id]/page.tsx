import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, HelpCircle, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { centsToInput } from "@/lib/money";
import { COURSE_ACCESS, COURSE_KINDS, percent } from "@/lib/courses";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { deleteCourseAction, deleteModuleAction, endAccessAction, grantAccessAction, saveCourseAction, saveModuleAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("editCourse");

export default async function CourseEditorPage({ params }: PageProps<"/app/kurse/[id]">) {
  const { id } = await params;
  const { membership } = await requirePermission("library.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("*").eq("id", id).eq("organization_id", membership.organizationId).maybeSingle();
  if (!course) notFound();
  const [{ data: modules }, { data: lessons }, { data: programs }, { data: enrollments }, { data: clients }] = await Promise.all([
    supabase.from("course_modules").select("id, title, position, unlock_after_days").eq("course_id", id).order("position").order("created_at"),
    supabase.from("course_lessons").select("id, module_id, title, position, quiz, library_item_id, prerequisite_lesson_id").eq("course_id", id).order("position").order("created_at"),
    supabase.from("workout_programs").select("id, name").eq("organization_id", membership.organizationId).is("client_id", null).is("archived_at", null).order("name"),
    supabase.from("course_enrollments").select("id, client_id, source, status, started_at, access_until, completed_at, clients(first_name, last_name)").eq("course_id", id).order("created_at", { ascending: false }),
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", membership.organizationId).not("status", "in", "(archived,cancelled,prospect)").order("first_name").limit(500),
  ]);
  const enrollmentIds = (enrollments ?? []).map((e) => e.id);
  const { data: progress } = enrollmentIds.length
    ? await supabase.from("course_progress").select("enrollment_id").not("completed_at", "is", null).in("enrollment_id", enrollmentIds)
    : { data: [] as { enrollment_id: string }[] };
  const totalLessons = lessons?.length ?? 0;
  const doneBy = new Map<string, number>();
  for (const p of progress ?? []) doneBy.set(p.enrollment_id, (doneBy.get(p.enrollment_id) ?? 0) + 1);
  const enrolled = new Set((enrollments ?? []).filter((e) => e.status === "active").map((e) => e.client_id));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/app/kurse" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("courses.title")}</Link>
      <PageHeader title={course.title} description={t(`courses.kinds.${course.kind}` as MessageKey)} actions={
        <Badge tone={course.status === "published" ? "success" : "neutral"}>{t(`courses.statuses.${course.status}` as MessageKey)}</Badge>
      } />

      <Card>
        <CardHeader title={t("courses.settings")} />
        <CardBody>
          <ActionForm action={saveCourseAction} submitLabel={t("common.save")} hidden={{ id }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("courses.fields.title")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={course.title} />}</Field>
              <Field label={t("courses.fields.kind")}>{(p) => <Select {...p} name="kind" defaultValue={course.kind}>{COURSE_KINDS.map((k) => <option key={k} value={k}>{t(`courses.kinds.${k}` as MessageKey)}</option>)}</Select>}</Field>
            </div>
            <Field label={t("courses.fields.summary")} hint={t("courses.fields.summaryHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="summary" maxLength={500} defaultValue={course.summary ?? ""} />}</Field>
            <Field label={t("courses.fields.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" rows={5} maxLength={8000} defaultValue={course.description ?? ""} />}</Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t("courses.fields.access")}>{(p) => <Select {...p} name="access" defaultValue={course.access}>{COURSE_ACCESS.map((a) => <option key={a} value={a}>{t(`courses.access.${a}` as MessageKey)}</option>)}</Select>}</Field>
              <Field label={t("courses.fields.price")} hint={t("courses.fields.priceHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="price" inputMode="decimal" defaultValue={centsToInput(course.price_cents)} />}</Field>
              <Field label={t("courses.fields.billing")}>{(p) => <Select {...p} name="billing" defaultValue={course.billing}><option value="one_time">{t("courses.billingShort.one_time")}</option><option value="monthly">{t("courses.billingShort.monthly")}</option></Select>}</Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("courses.fields.duration")} hint={t("courses.fields.durationHint")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="duration_days" type="number" min={1} max={3650} defaultValue={course.duration_days ?? ""} />}</Field>
              <Field label={t("courses.fields.program")} hint={t("courses.fields.programHint")} optionalLabel={t("common.optional")}>{(p) => (
                <Select {...p} name="workout_program_id" defaultValue={course.workout_program_id ?? ""}>
                  <option value="">{t("courses.fields.noProgram")}</option>
                  {(programs ?? []).map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                </Select>
              )}</Field>
            </div>
            <Field label={t("courses.fields.status")}>{(p) => <Select {...p} name="status" defaultValue={course.status}>{(["draft", "published", "archived"] as const).map((s) => <option key={s} value={s}>{t(`courses.statuses.${s}` as MessageKey)}</option>)}</Select>}</Field>
            {course.access === "paid" && <Alert>{t("courses.paidHint")}</Alert>}
          </ActionForm>
        </CardBody>
      </Card>

      <section aria-labelledby="content" className="space-y-4">
        <h2 id="content" className="text-lg font-semibold">{t("courses.content")}</h2>
        {(modules ?? []).map((m) => {
          const ls = (lessons ?? []).filter((l) => l.module_id === m.id);
          return (
            <Card key={m.id}>
              <CardHeader title={m.title} description={m.unlock_after_days ? t("courses.unlockAfter", { days: m.unlock_after_days }) : t("courses.unlockNow")} />
              <CardBody className="space-y-3">
                {ls.length === 0 ? <p className="text-sm text-fg-3">{t("courses.noLessons")}</p> : (
                  <ol className="divide-y divide-line">
                    {ls.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                        <Link href={`/app/kurse/${id}/lektion/${l.id}`} className="flex min-h-11 items-center gap-2 text-sm hover:text-gold">
                          {l.quiz ? <HelpCircle className="size-4 text-gold" aria-hidden /> : <CheckCircle2 className="size-4 text-fg-3" aria-hidden />}
                          {l.title}
                        </Link>
                        <span className="text-xs text-fg-3">{l.quiz ? t("courses.quiz") : l.library_item_id ? t("courses.media") : t("courses.text")}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <Link href={`/app/kurse/${id}/lektion/neu?modul=${m.id}`} className={buttonClasses("secondary", "sm")}><Plus className="size-4" aria-hidden />{t("courses.addLesson")}</Link>
                <details className="rounded-lg border border-line p-3">
                  <summary className="min-h-11 cursor-pointer py-2 text-sm">{t("courses.editModule")}</summary>
                  <ActionForm action={saveModuleAction} submitLabel={t("common.save")} variant="secondary" hidden={{ course: id, id: m.id }}>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label={t("courses.fields.moduleTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={m.title} />}</Field>
                      <Field label={t("courses.fields.position")}>{(p) => <Input {...p} name="position" type="number" min={0} max={999} defaultValue={m.position} />}</Field>
                      <Field label={t("courses.fields.unlockDays")}>{(p) => <Input {...p} name="unlock_after_days" type="number" min={0} max={3650} defaultValue={m.unlock_after_days} />}</Field>
                    </div>
                  </ActionForm>
                  <form action={deleteModuleAction} className="mt-2"><input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={m.id} />
                    <Button type="submit" variant="ghost" size="sm">{t("courses.deleteModule")}</Button></form>
                </details>
              </CardBody>
            </Card>
          );
        })}
        <Card>
          <CardHeader title={t("courses.addModule")} />
          <CardBody>
            <ActionForm action={saveModuleAction} submitLabel={t("courses.addModule")} variant="secondary" hidden={{ course: id, id: "" }} resetOnSuccess>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={t("courses.fields.moduleTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} />}</Field>
                <Field label={t("courses.fields.position")}>{(p) => <Input {...p} name="position" type="number" min={0} max={999} defaultValue={(modules ?? []).length} />}</Field>
                <Field label={t("courses.fields.unlockDays")} hint={t("courses.fields.unlockHint")}>{(p) => <Input {...p} name="unlock_after_days" type="number" min={0} max={3650} defaultValue={0} />}</Field>
              </div>
            </ActionForm>
          </CardBody>
        </Card>
      </section>

      <Card>
        <CardHeader title={t("courses.participantsTitle")} description={t("courses.participantsHint")} />
        <CardBody className="space-y-4">
          <ActionForm action={grantAccessAction} submitLabel={t("courses.grant")} variant="secondary" hidden={{ course: id }}>
            <Field label={t("courses.fields.client")}>{(p) => (
              <Select {...p} name="client" required defaultValue="">
                <option value="" disabled>{t("courses.fields.chooseClient")}</option>
                {(clients ?? []).filter((c) => !enrolled.has(c.id)).map((c) => <option key={c.id} value={c.id}>{[c.first_name, c.last_name].filter(Boolean).join(" ")}</option>)}
              </Select>
            )}</Field>
          </ActionForm>
          {(enrollments ?? []).length > 0 && (
            <ul className="divide-y divide-line" data-testid="course-participants">
              {(enrollments ?? []).map((e) => {
                const c = e.clients as unknown as { first_name: string; last_name: string | null } | null;
                return (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      {[c?.first_name, c?.last_name].filter(Boolean).join(" ")}
                      <span className="ml-2 text-fg-3">{t(`courses.sources.${e.source}` as MessageKey)} · {t("courses.progress", { p: percent(doneBy.get(e.id) ?? 0, totalLessons) })}</span>
                      {e.completed_at && <Badge tone="success" className="ml-2">{t("courses.completedOn", { date: formatDate(e.completed_at, locale) })}</Badge>}
                      {e.status === "ended" && <Badge className="ml-2">{t("courses.ended")}</Badge>}
                      {e.status === "active" && e.access_until && <span className="ml-2 text-xs text-fg-3">{t("courses.until", { date: formatDate(e.access_until, locale) })}</span>}
                    </span>
                    {e.status === "active" && (
                      <form action={endAccessAction}><input type="hidden" name="course" value={id} /><input type="hidden" name="id" value={e.id} />
                        <Button type="submit" variant="ghost" size="sm">{t("courses.endAccess")}</Button></form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      {course.status !== "published" && (
        <form action={deleteCourseAction}><input type="hidden" name="id" value={id} /><Button type="submit" variant="danger" size="sm">{t("courses.delete")}</Button></form>
      )}
    </div>
  );
}
