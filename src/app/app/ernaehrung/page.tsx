import Link from "next/link";
import { Apple, BookOpen, LibraryBig, Repeat, Salad } from "lucide-react";
import { loadEntitlements } from "@/server/billing";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { NewNutritionPlanForm } from "./new-plan-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("nutrition");
const TABS = ["plans", "templates", "clients"] as const;

export default async function NutritionPage({ searchParams }: PageProps<"/app/ernaehrung">) {
  const { permissions, membership } = await requireStaff();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab as (typeof TABS)[number]) ? (sp.tab as (typeof TABS)[number]) : "plans";
  const supabase = await createClient();
  let req = supabase
    .from("nutrition_plans")
    .select("id, name, description, updated_at, clients(first_name, last_name), nutrition_plan_versions(version, status)")
    .is("archived_at", null);
  if (tab === "templates") req = req.eq("is_template", true);
  else if (tab === "clients") req = req.not("client_id", "is", null);
  else req = req.eq("is_template", false).is("client_id", null);
  const { data: plans } = await req.order("updated_at", { ascending: false }).limit(200);
  const canManage = permissions.has("nutrition.manage");
  const hasLibrary = canManage && Boolean((await loadEntitlements(membership.organizationId))?.features.includes("templates"));
  const label = { plans: t("nutrition.plans"), templates: t("nutrition.templates"), clients: t("nutrition.clientPlans") };

  return (
    <>
      <PageHeader
        title={t("nutrition.title")}
        description={t("nutrition.subtitle")}
        actions={
          <>
            {hasLibrary && <ButtonLink href="/app/vorlagen?tab=nutrition" variant="secondary"><LibraryBig className="size-4" aria-hidden />{t("templateLibrary.startFromLibrary")}</ButtonLink>}
            <ButtonLink href="/app/ernaehrung/lebensmittel" variant="secondary"><Apple className="size-4" aria-hidden />{t("nutrition.foods")}</ButtonLink>
            <ButtonLink href="/app/ernaehrung/rezepte" variant="secondary"><BookOpen className="size-4" aria-hidden />{t("nutrition.recipes")}</ButtonLink>
            <ButtonLink href="/app/training/sammelwechsel?art=ernaehrung" variant="secondary"><Repeat className="size-4" aria-hidden />{t("coachS3.bulk.link")}</ButtonLink>
          </>
        }
      />
      <Alert tone="info" className="mb-4">{t("nutrition.disclaimer")}</Alert>
      <nav aria-label={t("nutrition.title")} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((k) => (
          <Link key={k} href={k === "plans" ? "/app/ernaehrung" : `/app/ernaehrung?tab=${k}`} aria-current={tab === k ? "page" : undefined}
            className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
            {label[k]}
          </Link>
        ))}
      </nav>
      {canManage && tab !== "clients" && <NewNutritionPlanForm template={tab === "templates"} />}
      {!plans?.length ? (
        <EmptyState icon={<Salad className="size-6" aria-hidden />} title={t("nutrition.emptyPlans")} text={t("nutrition.emptyPlansText")}
          action={hasLibrary && tab !== "clients" ? <ButtonLink href="/app/vorlagen?tab=nutrition"><LibraryBig className="size-4" aria-hidden />{t("templateLibrary.startFromLibrary")}</ButtonLink> : undefined} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => {
            const vs = p.nutrition_plan_versions ?? [];
            const draft = vs.some((v) => v.status === "draft");
            const pub = vs.filter((v) => v.status === "published").sort((a, b) => b.version - a.version)[0];
            return (
              <li key={p.id}>
                <Link href={`/app/ernaehrung/${p.id}`} className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-gold">
                  <Card className="h-full p-4 transition-colors hover:border-gold/50">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold">{p.name}</h2>
                      {draft ? <Badge tone="warning">{t("training.editor.draft")}</Badge> : pub ? <Badge tone="success">{t("training.editor.version", { version: pub.version })}</Badge> : null}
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
