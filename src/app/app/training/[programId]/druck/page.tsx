import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadVersionStructure } from "@/server/training";
import { PrintLogo } from "@/components/brand/logo";
import { ProgramView } from "../program-view";
import { PrintButton } from "./print-button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("printTrainingPlan");

export default async function PrintProgramPage({ params, searchParams }: PageProps<"/app/training/[programId]/druck">) {
  const { programId } = await params;
  const sp = await searchParams;
  const versionId = z.string().uuid().safeParse(sp.version);
  if (!z.string().uuid().safeParse(programId).success || !versionId.success) notFound();
  await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: program }, { data: version }] = await Promise.all([
    supabase.from("workout_programs").select("name, description, clients(first_name, last_name)").eq("id", programId).maybeSingle(),
    supabase.from("workout_program_versions").select("version, status, effective_from").eq("id", versionId.data).eq("program_id", programId).maybeSingle(),
  ]);
  if (!program || !version) notFound();
  const weeks = await loadVersionStructure(versionId.data);
  return (
    <article className="mx-auto max-w-3xl print:max-w-none">
      <div className="mb-6 flex items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <PrintLogo />
          <h1 className="mt-4 text-2xl font-semibold">{program.name}</h1>
          {program.clients && <p className="text-fg-2">{program.clients.first_name} {program.clients.last_name}</p>}
          <p className="text-sm text-fg-3">
            {t("training.editor.version", { version: version.version })}
            {version.effective_from ? ` · ${t("training.editor.publishedOn", { date: formatDate(version.effective_from, locale) })}` : ` · ${t("training.editor.draft")}`}
          </p>
        </div>
        <PrintButton />
      </div>
      {program.description && <p className="mb-6 text-fg-2">{program.description}</p>}
      <ProgramView weeks={weeks} print />
    </article>
  );
}
