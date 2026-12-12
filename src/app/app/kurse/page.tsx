import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { COURSE_KINDS } from "@/lib/courses";
import { createCourseAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("coursesPrograms");

export default async function CoursesPage() {
  const { membership } = await requirePermission("library.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: courses }, { data: enrollments }] = await Promise.all([
    supabase.from("courses").select("id, title, kind, status, access, price_cents, currency, billing").eq("organization_id", membership.organizationId).order("updated_at", { ascending: false }),
    supabase.from("course_enrollments").select("course_id, completed_at").eq("organization_id", membership.organizationId).eq("status", "active"),
  ]);
  const stats = new Map<string, { active: number; done: number }>();
  for (const e of enrollments ?? []) {
    const s = stats.get(e.course_id) ?? { active: 0, done: 0 };
    s.active++; if (e.completed_at) s.done++;
    stats.set(e.course_id, s);
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t("courses.title")} description={t("courses.subtitle")} />
      <Card>
        <CardHeader title={t("courses.create")} />
        <CardBody>
          <ActionForm action={createCourseAction} submitLabel={t("courses.create")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("courses.fields.title")}>{(p) => <Input {...p} name="title" required maxLength={160} />}</Field>
              <Field label={t("courses.fields.kind")}>{(p) => <Select {...p} name="kind">{COURSE_KINDS.map((k) => <option key={k} value={k}>{t(`courses.kinds.${k}` as MessageKey)}</option>)}</Select>}</Field>
            </div>
          </ActionForm>
        </CardBody>
      </Card>
      {!courses?.length ? <EmptyState icon={<GraduationCap className="size-6" aria-hidden />} title={t("courses.empty")} text={t("courses.emptyText")} /> : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {courses.map((c) => {
            const s = stats.get(c.id) ?? { active: 0, done: 0 };
            return (
              <li key={c.id}>
                <Link href={`/app/kurse/${c.id}`} className="block rounded-xl border border-line bg-bg-2 p-4 hover:border-gold/60">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.title}</span>
                    <Badge tone={c.status === "published" ? "success" : "neutral"}>{t(`courses.statuses.${c.status}` as MessageKey)}</Badge>
                    <Badge tone="gold">{t(`courses.kinds.${c.kind}` as MessageKey)}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-fg-2">
                    {c.access === "paid" && c.price_cents != null ? `${formatMoney(c.price_cents, locale, c.currency)} ${t(`courses.billingShort.${c.billing}` as MessageKey)}` : t(`courses.access.${c.access}` as MessageKey)}
                    {" · "}{t("courses.participants", { n: s.active, done: s.done })}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
