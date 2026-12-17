import Link from "next/link";
import { Plus } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { EQUIPMENTS, MUSCLES } from "@/lib/validation/training";
import { requireStaff } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { pageMetadata } from "@/lib/page-meta";
import { exerciseName } from "@/lib/exercise-name";

export const generateMetadata = () => pageMetadata("exercises");
const PAGE_SIZE = 48;

const querySchema = z.object({
  q: z.string().max(60).optional().catch(undefined),
  muscle: z.enum(MUSCLES).optional().catch(undefined),
  equipment: z.enum(EQUIPMENTS).optional().catch(undefined),
  source: z.enum(["custom", "library"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100).catch(1),
});

export default async function ExercisesPage({ searchParams }: PageProps<"/app/training/uebungen">) {
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const query = querySchema.parse(await searchParams);
  const supabase = await createClient();

  let req = supabase
    .from("exercises")
    .select("id, name_de, name_en, name_tr, primary_muscle, equipment, difficulty, organization_id", { count: "exact" })
    .is("archived_at", null)
    .or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`);
  if (query.source === "custom") req = req.not("organization_id", "is", null);
  if (query.source === "library") req = req.is("organization_id", null);
  if (query.muscle) req = req.eq("primary_muscle", query.muscle);
  if (query.equipment) req = req.eq("equipment", query.equipment);
  const q = query.q?.replace(/[,()*%\\:"']/g, " ").trim();
  if (q) req = req.or(`name_de.ilike.%${q}%,name_en.ilike.%${q}%,name_tr.ilike.%${q}%`);
  const from = (query.page - 1) * PAGE_SIZE;
  const { data: exercises, count } = await req.order(locale === "de" ? "name_de" : locale === "tr" ? "name_tr" : "name_en").range(from, from + PAGE_SIZE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const qs = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...query, page })) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      <PageHeader
        title={t("training.library")}
        description={t("training.libraryHint", { count: count ?? 0 })}
        actions={permissions.has("exercises.manage") && <ButtonLink href="/app/training/uebungen/neu"><Plus className="size-4" aria-hidden />{t("training.newExercise")}</ButtonLink>}
      />
      <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_160px_auto]" role="search">
        <label className="sr-only" htmlFor="ex-q">{t("training.searchExercises")}</label>
        <Input id="ex-q" name="q" defaultValue={query.q} placeholder={t("training.searchExercises")} type="search" />
        <label className="sr-only" htmlFor="ex-muscle">{t("training.muscle")}</label>
        <Select id="ex-muscle" name="muscle" defaultValue={query.muscle ?? ""}>
          <option value="">{t("training.muscle")}</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{t(`training.muscles.${m}` as MessageKey)}</option>)}
        </Select>
        <label className="sr-only" htmlFor="ex-eq">{t("training.equipment")}</label>
        <Select id="ex-eq" name="equipment" defaultValue={query.equipment ?? ""}>
          <option value="">{t("training.equipment")}</option>
          {EQUIPMENTS.map((m) => <option key={m} value={m}>{t(`training.equipments.${m}` as MessageKey)}</option>)}
        </Select>
        <label className="sr-only" htmlFor="ex-src">{t("training.allExercises")}</label>
        <Select id="ex-src" name="source" defaultValue={query.source ?? ""}>
          <option value="">{t("training.allExercises")}</option>
          <option value="custom">{t("training.customExercises")}</option>
          <option value="library">{t("training.libraryBadge")}</option>
        </Select>
        <button type="submit" className={buttonClasses("secondary")}>{t("common.search")}</button>
      </form>

      {!exercises?.length ? (
        <EmptyState title={t("training.noExercises")} />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {exercises.map((e) => (
            <li key={e.id}>
              <Link href={`/app/training/uebungen/${e.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-gold">
                <Card className="flex min-h-16 items-center justify-between gap-3 p-3 transition-colors hover:border-gold/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{exerciseName(e, locale)}</p>
                    <p className="truncate text-xs text-fg-3">
                      {t(`training.muscles.${e.primary_muscle}` as MessageKey)} · {t(`training.equipments.${e.equipment}` as MessageKey)}
                    </p>
                  </div>
                  {e.organization_id && <Badge tone="gold">{t("training.customBadge")}</Badge>}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label={t("training.library")}>
          {query.page > 1 ? <Link className={buttonClasses("secondary", "sm")} href={`/app/training/uebungen${qs(query.page - 1)}`}>{t("common.previous")}</Link> : <span />}
          <span className="text-fg-3">{t("common.page", { page: query.page, pages })}</span>
          {query.page < pages ? <Link className={buttonClasses("secondary", "sm")} href={`/app/training/uebungen${qs(query.page + 1)}`}>{t("common.next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
