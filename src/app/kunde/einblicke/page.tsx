import { Lightbulb, Search } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadDayData } from "@/server/insights";
import { isoDateInTz } from "@/server/training";
import { detectPlateau, findPatterns, plateauCauses, weeklySlope, type PatternKey, type CauseKey } from "@/lib/insights/patterns";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { CapsuleCard, ClothingCard, type CapsuleView, type ClothingView } from "./insight-cards";

export const generateMetadata = () => pageMetadata("insights");

const KCAL_PATTERNS: PatternKey[] = ["sleepKcal", "weekendKcal"];
const KCAL_CAUSES: CauseKey[] = ["logging", "weekend", "nearGoal", "protein"];

/** N1, N2, N11, N18: Einblicke aus den eigenen Daten (Kunden und Selbst-Tracker), ohne KI. */
export default async function InsightsPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const today = isoDateInTz(new Date());
  const supabase = await createClient();
  const [data, { data: settings }, { data: capsules }, { data: goals }] = await Promise.all([
    loadDayData(clientId, today, 60),
    supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight, kcal_goal, protein_goal_g").eq("client_id", clientId).maybeSingle(),
    supabase.from("time_capsules").select("id, message, open_on, snapshot, opened_at, created_at").eq("client_id", clientId).order("open_on", { ascending: true }).limit(40),
    supabase.from("clothing_goals").select("id, label, metric_key, start_value, target_value, fit_log, achieved_at, created_at").eq("client_id", clientId).order("created_at").limit(10),
  ]);
  const hideKcal = settings?.hide_calories ?? false;
  const hideWeight = settings?.hide_body_weight ?? false;
  const nf = (n: number, d = 0) => formatNumber(n, locale, d);

  const patterns = findPatterns(data.days).filter((p) => !(hideKcal && KCAL_PATTERNS.includes(p.key)));
  const plateau = hideWeight ? null : detectPlateau(data.weighIns, today);
  const recentWeigh = data.weighIns.filter((w) => w.date >= data.days[32]?.date);
  let causes: { key: CauseKey; params: Record<string, number> }[] = [];
  if (plateau) {
    const now = data.days.filter((d) => d.date >= plateau.from);
    const before = data.days.filter((d) => d.date < plateau.from).slice(-28);
    causes = plateauCauses(now, before, { kcal: settings?.kcal_goal ?? null, protein: settings?.protein_goal_g ?? null })
      .filter((c) => !(hideKcal && KCAL_CAUSES.includes(c.key)));
  }
  const fmtParams = (p: Record<string, number>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, nf(v, 1)]));

  const capsuleViews: CapsuleView[] = (capsules ?? []).map((c) => ({
    id: c.id, openOn: c.open_on, createdAt: c.created_at, openedAt: c.opened_at,
    // Inhalt erst nach dem Öffnen an den Browser geben
    message: c.opened_at ? c.message : null,
    thenKg: !hideWeight && c.opened_at && c.snapshot && typeof (c.snapshot as { weight?: unknown }).weight === "number" ? (c.snapshot as { weight: number }).weight : null,
  }));
  const clothingViews: ClothingView[] = (goals ?? []).map((g) => ({
    id: g.id, label: g.label, metric: g.metric_key as ClothingView["metric"], start: Number(g.start_value), target: Number(g.target_value),
    current: data.latest[g.metric_key] ?? null, achievedAt: g.achieved_at,
    lastTry: Array.isArray(g.fit_log) && g.fit_log.length ? (g.fit_log.at(-1) as ClothingView["lastTry"]) : null,
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("smart.insights.title")} description={t("smart.insights.lead")} />

      <Card data-testid="insight-patterns">
        <CardHeader title={<span className="flex items-center gap-2"><Lightbulb className="size-4 text-gold" aria-hidden />{t("smart.insights.patterns.title")}</span>}
          description={t("smart.insights.patterns.lead")} />
        <CardBody className="space-y-3">
          {patterns.length ? (
            <ul className="space-y-2">
              {patterns.slice(0, 5).map((p) => (
                <li key={p.key} className="rounded-lg border border-line bg-surface-2 p-3 text-sm" data-testid={`pattern-${p.key}`}>
                  {t(`smart.insights.patterns.items.${p.key}` as MessageKey, fmtParams(p.params))}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-fg-2">{t("smart.insights.patterns.empty")}</p>}
          <p className="text-xs text-fg-3">{t("smart.insights.patterns.note")}</p>
        </CardBody>
      </Card>

      {!hideWeight && (
        <Card data-testid="insight-plateau">
          <CardHeader title={<span className="flex items-center gap-2"><Search className="size-4 text-gold" aria-hidden />{t("smart.insights.plateau.title")}</span>}
            description={t("smart.insights.plateau.lead")} />
          <CardBody className="space-y-3 text-sm">
            {plateau ? (
              <>
                <p className="font-medium" data-testid="plateau-found">{t("smart.insights.plateau.found", { days: plateau.days, slope: nf(plateau.slope, 2) })}</p>
                <h3 className="font-semibold">{t("smart.insights.plateau.causesTitle")}</h3>
                {causes.length ? (
                  <ul className="list-disc space-y-1 pl-5" data-testid="plateau-causes">
                    {causes.map((c) => <li key={c.key}>{t(`smart.insights.plateau.causes.${c.key}` as MessageKey, fmtParams(c.params))}</li>)}
                  </ul>
                ) : <p className="text-fg-2">{t("smart.insights.plateau.noCause")}</p>}
              </>
            ) : recentWeigh.length >= 4 ? (
              <p className="text-fg-2" data-testid="plateau-none">{t("smart.insights.plateau.none", { slope: nf(weeklySlope(recentWeigh), 2) })}</p>
            ) : <p className="text-fg-2">{t("smart.insights.plateau.tooFew")}</p>}
          </CardBody>
        </Card>
      )}

      <ClothingCard goals={clothingViews} />
      <CapsuleCard capsules={capsuleViews} today={today} nowKg={hideWeight ? null : (data.latest.weight ?? null)} />
    </div>
  );
}
