import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadVersionStructure } from "@/server/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { archiveProgramAction, createDraftAction, duplicateProgramAction } from "../actions";
import { ProgramBuilder } from "./builder";
import { ProgramView } from "./program-view";
import { ProgramMetaForm } from "./meta-form";
import { PublishForm } from "./publish-form";
import { pageMetadata } from "@/lib/page-meta";
import { PlanWarningsCard } from "@/components/coach-tools/plan-warnings-card";

export const generateMetadata = () => pageMetadata("trainingProgram");

export default async function ProgramPage({ params, searchParams }: PageProps<"/app/training/[programId]">) {
  const { programId } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(programId).success) notFound();
  const { permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();

  const { data: program } = await supabase
    .from("workout_programs")
    .select("id, name, description, goal, is_template, client_id, archived_at, clients(id, first_name, last_name)")
    .eq("id", programId)
    .maybeSingle();
  if (!program) notFound();

  const [{ data: versions }, { data: assignments }] = await Promise.all([
    supabase.from("workout_program_versions").select("id, version, status, effective_from, published_at, change_note").eq("program_id", programId).order("version", { ascending: false }),
    supabase.from("program_assignments").select("id, status, start_date, clients(id, first_name, last_name)").eq("program_id", programId).in("status", ["scheduled", "active", "paused"]),
  ]);
  const all = versions ?? [];
  const requested = typeof sp.version === "string" ? all.find((v) => v.id === sp.version) : undefined;
  const draft = all.find((v) => v.status === "draft");
  const current = requested ?? draft ?? all[0];
  const canManage = permissions.has("training.manage");
  const editable = canManage && current?.status === "draft" && !program.archived_at;
  const structure = current ? await loadVersionStructure(current.id) : [];
  const latestPublished = all.find((v) => v.status !== "draft");
  const today = new Date().toISOString().slice(0, 10);
  // Plan-Warnungen für den Kunden des Plans bzw. den ersten zugewiesenen Kunden
  const warnClient = program.client_id ?? assignments?.find((a) => a.clients)?.clients?.id ?? null;

  return (
    <>
      <Link href="/app/training" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden />{t("training.title")}
      </Link>
      <PageHeader
        title={program.name}
        description={program.clients ? `${program.clients.first_name} ${program.clients.last_name ?? ""}` : program.is_template ? t("training.templates") : undefined}
        actions={
          <>
            {current && (
              <Link href={`/app/training/${program.id}/druck?version=${current.id}`} className={buttonClasses("secondary")} target="_blank">
                <Printer className="size-4" aria-hidden />{t("training.editor.print")}
              </Link>
            )}
            {canManage && (
              <form action={duplicateProgramAction}>
                <input type="hidden" name="programId" value={program.id} />
                <Button type="submit" variant="secondary">{t("training.editor.duplicate")}</Button>
              </form>
            )}
            {canManage && !program.is_template && (
              <form action={duplicateProgramAction}>
                <input type="hidden" name="programId" value={program.id} />
                <input type="hidden" name="template" value="1" />
                <Button type="submit" variant="secondary">{t("training.editor.saveAsTemplate")}</Button>
              </form>
            )}
          </>
        }
      />

      {sp.vorlage && <Alert tone="success" className="mb-4">{t("templateLibrary.imported")}</Alert>}
      {sp.published && <Alert tone="success" className="mb-4">{t("training.editor.published", { version: latestPublished?.version ?? 1 })}</Alert>}

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          {current && editable ? (
            <ProgramBuilder versionId={current.id} initial={structure} />
          ) : (
            <>
              {current?.status !== "draft" && canManage && (
                <Alert tone="info">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{t("training.editor.readOnly")}</span>
                    {!draft && (
                      <form action={createDraftAction}>
                        <input type="hidden" name="programId" value={program.id} />
                        <Button type="submit" size="sm">{t("training.editor.newDraft")}</Button>
                      </form>
                    )}
                    {draft && <Link href={`/app/training/${program.id}`} className={buttonClasses("primary", "sm")}>{t("training.editor.draft")}</Link>}
                  </div>
                </Alert>
              )}
              <ProgramView weeks={structure} />
            </>
          )}
        </div>

        <aside className="space-y-4">
          {editable && current && <PublishForm versionId={current.id} programId={program.id} defaultDate={today} />}
          {warnClient && <PlanWarningsCard clientId={warnClient} exerciseIds={structure.flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.exercise_id)))} />}

          <Card>
            <CardHeader title={t("training.editor.versions")} />
            <CardBody>
              <ul className="space-y-1">
                {all.map((v) => (
                  <li key={v.id}>
                    <Link href={`/app/training/${program.id}?version=${v.id}`} aria-current={v.id === current?.id ? "page" : undefined}
                      className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-surface-2 aria-[current=page]:bg-surface-2">
                      <span>{t("training.editor.version", { version: v.version })}</span>
                      {v.status === "draft" ? <Badge tone="warning">{t("training.editor.draft")}</Badge>
                        : <span className="text-xs text-fg-3">{t("training.editor.publishedOn", { date: formatDate(v.effective_from!, locale) })}</span>}
                    </Link>
                    {v.change_note && <p className="px-2 pb-1 text-xs text-fg-3">{v.change_note}</p>}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          {!!assignments?.length && (
            <Card>
              <CardHeader title={t("training.assign.clients")} />
              <CardBody>
                <ul className="space-y-1 text-sm">
                  {assignments.map((a) => a.clients && (
                    <li key={a.id}><Link href={`/app/kunden/${a.clients.id}`} className="inline-flex min-h-11 items-center hover:text-gold">{a.clients.first_name} {a.clients.last_name}</Link></li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          {canManage && (
            <Card>
              <CardHeader title={t("training.editor.settings")} />
              <CardBody className="space-y-4">
                <ProgramMetaForm id={program.id} name={program.name} description={program.description ?? ""} goal={program.goal ?? ""} />
                <form action={archiveProgramAction}>
                  <input type="hidden" name="programId" value={program.id} />
                  <Button type="submit" variant="danger" size="sm">{t("training.editor.deleteProgram")}</Button>
                  <p className="mt-2 text-xs text-fg-3">{t("training.editor.archiveConfirm")}</p>
                </form>
              </CardBody>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
