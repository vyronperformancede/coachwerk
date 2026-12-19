import Link from "next/link";
import { Dumbbell, Library, LibraryBig, Repeat } from "lucide-react";
import { loadEntitlements } from "@/server/billing";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { NewProgramForm } from "./new-program-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("training");

const TABS = ["programs", "templates", "clients"] as const;

export default async function TrainingPage({ searchParams }: PageProps<"/app/training">) {
  const { permissions, membership } = await requireStaff();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as (typeof TABS)[number]) : "programs";
  const supabase = await createClient();

  let req = supabase
    .from("workout_programs")
    .select("id, name, description, is_template, client_id, updated_at, clients(first_name, last_name), workout_program_versions(version, status, effective_from)")
    .is("archived_at", null);
  if (tab === "templates") req = req.eq("is_template", true);
  else if (tab === "clients") req = req.not("client_id", "is", null);
  else req = req.eq("is_template", false).is("client_id", null);
  const { data: programs } = await req.order("updated_at", { ascending: false }).limit(200);
  const canManage = permissions.has("training.manage");
  const hasLibrary = canManage && Boolean((await loadEntitlements(membership.organizationId))?.features.includes("templates"));

  const tabLabel = { programs: t("training.programs"), templates: t("training.templates"), clients: t("training.clientPrograms") };

  return (
    <>
      <PageHeader
        title={t("training.title")}
        description={t("training.subtitle")}
        actions={
          <>
            {hasLibrary && <ButtonLink href="/app/vorlagen" variant="secondary"><LibraryBig className="size-4" aria-hidden />{t("templateLibrary.startFromLibrary")}</ButtonLink>}
            <ButtonLink href="/app/training/uebungen" variant="secondary"><Library className="size-4" aria-hidden />{t("training.library")}</ButtonLink>
            <ButtonLink href="/app/training/sammelwechsel" variant="secondary"><Repeat className="size-4" aria-hidden />{t("coachS3.bulk.link")}</ButtonLink>
          </>
        }
      />

      <nav aria-label={t("training.title")} className="mb-4 flex flex-wrap gap-x-1 border-b border-line">
        {TABS.map((k) => (
          <Link key={k} href={k === "programs" ? "/app/training" : `/app/training?tab=${k}`} aria-current={tab === k ? "page" : undefined}
            className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
            {tabLabel[k]}
          </Link>
        ))}
      </nav>

      {canManage && tab !== "clients" && <NewProgramForm template={tab === "templates"} />}

      {!programs?.length ? (
        <EmptyState icon={<Dumbbell className="size-6" aria-hidden />} title={t("training.emptyPrograms")} text={t("training.emptyProgramsText")}
          action={hasLibrary && tab !== "clients" ? <ButtonLink href="/app/vorlagen"><LibraryBig className="size-4" aria-hidden />{t("templateLibrary.startFromLibrary")}</ButtonLink> : undefined} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {programs.map((p) => {
            const versions = p.workout_program_versions ?? [];
            const latest = [...versions].sort((a, b) => b.version - a.version)[0];
            const published = versions.filter((v) => v.status !== "draft").sort((a, b) => b.version - a.version)[0];
            return (
              <li key={p.id}>
                <Link href={`/app/training/${p.id}`} className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-gold">
                  <Card className="h-full p-4 transition-colors hover:border-gold/50">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-fg">{p.name}</h2>
                      {latest?.status === "draft" ? <Badge tone="warning">{t("training.editor.draft")}</Badge> : published ? <Badge tone="success">{t("training.editor.version", { version: published.version })}</Badge> : null}
                    </div>
                    {p.clients && <p className="mt-1 text-sm text-gold">{p.clients.first_name} {p.clients.last_name}</p>}
                    {p.description && <p className="mt-2 line-clamp-2 text-sm text-fg-2">{p.description}</p>}
                    <p className="mt-3 text-xs text-fg-3">{formatDate(p.updated_at, locale)}</p>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
