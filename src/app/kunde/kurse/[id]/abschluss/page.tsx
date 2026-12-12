import { notFound } from "next/navigation";
import { Award } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { PrintButton } from "@/components/ui/print-button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("completion");

/** Abschlussbestätigung (Teilnahmebestätigung, kein Zertifikat einer Prüfstelle). */
export default async function CourseCompletionPage({ params }: PageProps<"/kunde/kurse/[id]/abschluss">) {
  const { id } = await params;
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: e }, { data: course }, { data: client }, { data: org }] = await Promise.all([
    supabase.from("course_enrollments").select("completed_at").eq("course_id", id).eq("client_id", clientId).maybeSingle(),
    supabase.from("courses").select("title").eq("id", id).maybeSingle(),
    supabase.from("clients").select("first_name, last_name").eq("id", clientId).single(),
    supabase.from("organizations").select("name").eq("id", membership.organizationId).single(),
  ]);
  if (!e?.completed_at || !course) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-2xl border border-gold/50 p-8 text-center print:border-black">
        <Award className="mx-auto size-12 text-gold" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">{t("courses.certificateTitle")}</h1>
        <p className="mt-4 text-fg-2">{t("courses.certificateText", { name: [client?.first_name, client?.last_name].filter(Boolean).join(" "), course: course.title, date: formatDate(e.completed_at, locale) })}</p>
        <p className="mt-6 text-sm text-fg-3">{org?.name}</p>
        <p className="mt-2 text-xs text-fg-3">{t("courses.certificateNote")}</p>
      </div>
      <div className="print:hidden"><PrintButton label={t("courses.print")} /></div>
    </div>
  );
}
