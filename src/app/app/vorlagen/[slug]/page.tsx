import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { contentLocale, intlTag, type Locale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireFeature, loadEntitlements } from "@/server/billing";
import { findTemplate, type NutritionTemplate, type TemplateExercise, type TrainingTemplate } from "@/content/templates";
import { nutritionCodes, sumItems, trainingSlugs, type Per100, type Totals } from "@/lib/templates/build";
import { Card, CardBody } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { importLibraryTemplateAction } from "../actions";
import { TemplateBadges } from "../template-badges";

export const generateMetadata = () => pageMetadata("templateLibrary");

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

const weekdayName = (day: number, locale: Locale) =>
  new Intl.DateTimeFormat(intlTag(locale), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + day)));

export default async function TemplateDetailPage({ params }: PageProps<"/app/vorlagen/[slug]">) {
  const { membership, permissions } = await requireFeature("templates");
  const { slug } = await params;
  const tpl = findTemplate(slug);
  if (!tpl) notFound();
  const { t, locale } = await getT();
  const ent = await loadEntitlements(membership.organizationId);
  const planOk = tpl.kind === "training" || Boolean(ent?.features.includes("nutrition"));
  const canImport = permissions.has(tpl.kind === "training" ? "training.manage" : "nutrition.manage");

  return (
    <>
      <div className="mb-3">
        <ButtonLink href={tpl.kind === "training" ? "/app/vorlagen" : "/app/vorlagen?tab=nutrition"} variant="ghost" size="sm">
          <ArrowLeft className="size-4" aria-hidden />{t("templateLibrary.back")}
        </ButtonLink>
      </div>
      <PageHeader title={tpl.name[locale]} description={tpl.summary[locale]} />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="min-w-0 space-y-4">
          <Card><CardBody className="space-y-3">
            <TemplateBadges tpl={tpl} t={t} locale={locale} />
            <p className="text-sm text-fg-2">{tpl.description[locale]}</p>
          </CardBody></Card>
          {tpl.kind === "training" ? <TrainingPreview tpl={tpl} t={t} locale={locale} /> : <NutritionPreview tpl={tpl} t={t} locale={locale} />}
        </div>
        <Card className="lg:sticky lg:top-4"><CardBody className="space-y-3">
          <p className="text-sm text-fg-2">{t("templateLibrary.importHint")}</p>
          {!planOk ? (
            <Alert tone="warning">{t("templateLibrary.errors.plan")}</Alert>
          ) : !canImport ? (
            <Alert tone="info">{t("errors.forbidden")}</Alert>
          ) : (
            <ActionForm action={importLibraryTemplateAction} submitLabel={t("templateLibrary.import")} hidden={{ slug: tpl.slug }} />
          )}
        </CardBody></Card>
      </div>
    </>
  );
}

function exerciseLine(e: TemplateExercise, t: T, locale: Locale): string {
  const reps = e.reps ? (e.reps[0] === e.reps[1] ? String(e.reps[0]) : `${e.reps[0]}–${e.reps[1]}`) : null;
  const parts = [reps ? t("templateLibrary.setsReps", { sets: e.sets, reps }) : t("templateLibrary.setsSeconds", { sets: e.sets, seconds: formatNumber(e.seconds ?? 0, locale) })];
  if (e.warmup) parts.push(t("templateLibrary.warmup", { count: e.warmup }));
  if (e.rir != null) parts.push(t("templateLibrary.rir", { value: e.rir }));
  if (e.rpe != null) parts.push(t("templateLibrary.rpe", { value: formatNumber(e.rpe, locale, e.rpe % 1 ? 1 : 0) }));
  if (e.rest) parts.push(t("templateLibrary.rest", { seconds: e.rest }));
  return parts.join(" · ");
}

async function TrainingPreview({ tpl, t, locale }: { tpl: TrainingTemplate; t: T; locale: Locale }) {
  const supabase = await createClient();
  const { data } = await supabase.from("exercises").select("slug, name_de, name_en").is("organization_id", null).in("slug", trainingSlugs(tpl));
  const lang = contentLocale(locale);
  const names = new Map((data ?? []).map((x) => [x.slug, (lang === "en" ? x.name_en : null) ?? x.name_de]));
  return (
    <>
      {tpl.weeks.map((w, wi) => (
        <section key={wi} className="space-y-3">
          {tpl.weeks.length > 1 && (
            <h2 className="flex items-center gap-2 font-semibold">
              {w.label?.[locale] ?? t("templateLibrary.week", { n: wi + 1 })}
              {w.phase && <Badge tone={w.deload ? "info" : "neutral"}>{w.phase[locale]}</Badge>}
            </h2>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {w.days.map((d) => (
              <Card key={d.day}><CardBody className="space-y-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-fg-3">{weekdayName(d.day, locale)}</p>
                  <h3 className="font-semibold">{d.name[locale]}</h3>
                  {d.notes && <p className="mt-1 text-xs text-fg-2">{d.notes[locale]}</p>}
                </div>
                <ol className="space-y-2">
                  {d.exercises.map((e, ei) => (
                    <li key={ei} className="text-sm">
                      <span className="font-medium text-fg">{names.get(e.slug) ?? e.slug}</span>
                      {e.group && <Badge className="ml-2">{t("templateLibrary.circuit")}</Badge>}
                      <span className="block text-xs text-fg-2">{exerciseLine(e, t, locale)}</span>
                      {e.note && <span className="block text-xs text-fg-3">{e.note[locale]}</span>}
                    </li>
                  ))}
                </ol>
              </CardBody></Card>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function macroLine(x: Totals, t: T, locale: Locale) {
  return t("templateLibrary.macros", {
    kcal: formatNumber(Math.round(x.kcal), locale), protein: formatNumber(Math.round(x.protein), locale),
    carbs: formatNumber(Math.round(x.carbs), locale), fat: formatNumber(Math.round(x.fat), locale),
  });
}

async function NutritionPreview({ tpl, t, locale }: { tpl: NutritionTemplate; t: T; locale: Locale }) {
  const supabase = await createClient();
  const { data } = await supabase.from("base_foods").select("source_code, name_de, name_en, name_tr, unit, kcal, protein_g, carbs_g, fat_g, fiber_g").in("source_code", nutritionCodes(tpl));
  const rows = data ?? [];
  const per100 = new Map<string, Per100>(rows.map((b) => [b.source_code, b]));
  const name = (code: string) => {
    const b = rows.find((x) => x.source_code === code);
    if (!b) return code;
    return (locale === "en" ? b.name_en : locale === "tr" ? (b.name_tr ?? b.name_en) : null) ?? b.name_de;
  };
  const unit = (code: string) => rows.find((x) => x.source_code === code)?.unit ?? "g";
  return (
    <>
      <Alert tone="info">{t("templateLibrary.nutritionDisclaimer")}</Alert>
      {tpl.days.map((d, di) => {
        const total = sumItems(d.meals.flatMap((m) => m.items), per100);
        return (
          <section key={di} className="space-y-3">
            <Card><CardBody className="space-y-1">
              <h2 className="font-semibold">{d.name[locale]}</h2>
              {d.weekdays.length < 7 && <p className="text-xs text-fg-3">{d.weekdays.map((w) => weekdayName(w, locale)).join(", ")}</p>}
              <p className="text-sm"><span className="text-fg-3">{t("templateLibrary.targets")}: </span>
                {macroLine({ kcal: d.targets.kcal, protein: d.targets.protein, carbs: d.targets.carbs, fat: d.targets.fat, fiber: d.targets.fiber }, t, locale)}
              </p>
              <p className="text-sm"><span className="text-fg-3">{t("templateLibrary.calculated")}: </span>{macroLine(total, t, locale)}</p>
              {d.notes && <p className="text-xs text-fg-2">{d.notes[locale]}</p>}
            </CardBody></Card>
            <div className="grid gap-3 md:grid-cols-2">
              {d.meals.map((m, mi) => (
                <Card key={mi}><CardBody className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-semibold">{m.name[locale]}</h3>
                    <span className="text-xs text-fg-3">{m.time}</span>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {m.items.map((it) => (
                      <li key={it.code} className="flex justify-between gap-3">
                        <span className="min-w-0">{name(it.code)}</span>
                        <span className="shrink-0 text-fg-2">{formatNumber(it.amount, locale)} {unit(it.code)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-fg-3">{macroLine(sumItems(m.items, per100), t, locale)}</p>
                </CardBody></Card>
              ))}
            </div>
          </section>
        );
      })}
      <p className="text-xs text-fg-3">{t("templateLibrary.source")}</p>
    </>
  );
}
