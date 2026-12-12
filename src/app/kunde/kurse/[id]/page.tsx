import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, Lock } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOutline } from "@/server/courses";
import { percent } from "@/lib/courses";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { buttonClasses } from "@/components/ui/button";
import { enrollFreeAction, purchaseCourseAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("course");

export default async function ClientCoursePage({ params }: PageProps<"/kunde/kurse/[id]">) {
  const { id } = await params;
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: course }, { data: enrollment }, { data: openPayment }] = await Promise.all([
    supabase.from("courses").select("id, title, summary, description, kind, access, price_cents, currency, billing, duration_days").eq("id", id).maybeSingle(),
    supabase.from("course_enrollments").select("status, started_at, access_until, completed_at").eq("course_id", id).eq("client_id", clientId).maybeSingle(),
    supabase.from("coaching_payments").select("id").eq("course_id", id).eq("client_id", clientId).eq("status", "open").maybeSingle(),
  ]);
  if (!course) notFound();
  const outline = await loadOutline(id);
  const now = new Date().getTime();
  const hasAccess = enrollment?.status === "active" && (!enrollment.access_until || new Date(enrollment.access_until).getTime() > now);
  const next = outline.lessons.find((l) => l.unlocked && !l.completed);
  const price = course.price_cents != null ? `${formatMoney(course.price_cents, locale, course.currency)} ${t(`courses.billingShort.${course.billing}` as MessageKey)}` : "";
  return (
    <div className="space-y-6">
      <Link href="/kunde/kurse" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("courses.clientTitle")}</Link>
      <PageHeader title={course.title} description={course.summary ?? undefined} actions={<Badge tone="gold">{t(`courses.kinds.${course.kind}` as MessageKey)}</Badge>} />
      {course.description && <p className="whitespace-pre-line break-words text-sm leading-relaxed text-fg-2">{course.description}</p>}

      {hasAccess ? (
        <Card>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">{t("courses.progressOf", { done: outline.done, total: outline.lessons.length, p: percent(outline.done, outline.lessons.length) })}</p>
              {enrollment?.access_until && <p className="text-xs text-fg-3">{t("courses.until", { date: formatDate(enrollment.access_until, locale) })}</p>}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={t("courses.progressLabel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(outline.done, outline.lessons.length)}>
              <div className="h-full bg-gold" style={{ width: `${percent(outline.done, outline.lessons.length)}%` }} />
            </div>
            {enrollment?.completed_at
              ? <Link href={`/kunde/kurse/${id}/abschluss`} className={buttonClasses()}>{t("courses.certificate")}</Link>
              : next && <Link href={`/kunde/kurse/${id}/${next.lesson_id}`} className={buttonClasses()}>{outline.done ? t("courses.continue") : t("courses.start")}</Link>}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="space-y-3">
            {course.access === "free" && (
              <ActionForm action={enrollFreeAction} submitLabel={t("courses.enroll")} hidden={{ course: id }}>
                <p className="text-sm text-fg-2">{t("courses.freeHint")}</p>
              </ActionForm>
            )}
            {course.access === "paid" && (
              <ActionForm action={purchaseCourseAction} submitLabel={openPayment ? t("courses.toPayment") : t("courses.buy", { price })} hidden={{ course: id }}>
                <p className="text-sm text-fg-2">{t("courses.paidClientHint")}</p>
              </ActionForm>
            )}
            {course.access === "invite" && <Alert>{t("courses.inviteHint")}</Alert>}
            {enrollment && !hasAccess && <Alert tone="warning">{t("courses.accessEnded")}</Alert>}
          </CardBody>
        </Card>
      )}

      <section aria-labelledby="outline" className="space-y-3">
        <h2 id="outline" className="font-semibold">{t("courses.outline")}</h2>
        {outline.modules.map((m) => (
          <Card key={m.id}>
            <CardHeader title={m.title} description={hasAccess && m.unlockAt && new Date(m.unlockAt).getTime() > now ? t("courses.unlocksOn", { date: formatDate(m.unlockAt, locale) }) : undefined} />
            <CardBody>
              <ol className="space-y-1">
                {m.lessons.map((l) => (
                  <li key={l.lesson_id} className="flex items-center gap-2 text-sm">
                    {l.completed ? <CheckCircle2 className="size-4 text-success" aria-label={t("courses.done")} /> : l.unlocked ? <Circle className="size-4 text-fg-3" aria-hidden /> : <Lock className="size-4 text-fg-3" aria-label={t("courses.locked")} />}
                    {l.unlocked ? <Link href={`/kunde/kurse/${id}/${l.lesson_id}`} className="inline-flex min-h-11 items-center hover:text-gold">{l.lesson_title}</Link> : <span className="inline-flex min-h-11 items-center text-fg-3">{l.lesson_title}</span>}
                    {l.is_quiz && <Badge>{t("courses.quiz")}</Badge>}
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        ))}
      </section>
    </div>
  );
}
