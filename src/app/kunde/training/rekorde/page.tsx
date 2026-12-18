import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { exerciseName } from "@/lib/exercise-name";
import { formatNumber } from "@/i18n/format";
import { isoDateInTz } from "@/server/training";
import { loadTrainingData } from "@/server/training-analytics";
import { strengthForecast, strengthPoints } from "@/lib/compass/training";
import { ForecastCard, type ForecastView } from "./forecast-card";

export const generateMetadata = () => pageMetadata("records");

export default async function RecordsPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: prs } = await supabase
    .from("personal_records")
    .select("exercise_id, kind, value, weight_kg, reps, achieved_at, exercises(name_de, name_en, name_tr)")
    .eq("client_id", clientId)
    .order("achieved_at", { ascending: false })
    .limit(400);
  const byExercise = new Map<string, { name: string; rows: NonNullable<typeof prs> }>();
  for (const p of prs ?? []) {
    const g = byExercise.get(p.exercise_id) ?? { name: exerciseName(p.exercises, locale), rows: [] };
    g.rows.push(p);
    byExercise.set(p.exercise_id, g);
  }
  // M7: Kraft-Prognose für gesetzte Ziele
  const today = isoDateInTz(new Date());
  const { data: targets } = await supabase.from("strength_targets").select("exercise_id, target_kg").eq("client_id", clientId).order("created_at").limit(20);
  const from = new Date(Date.parse(`${today}T12:00:00Z`) - 84 * 86_400_000).toISOString().slice(0, 10);
  const train = targets?.length ? await loadTrainingData(clientId, from, today) : { sets: [] };
  const nf = (n: number) => formatNumber(n, locale, 1);
  const forecasts: ForecastView[] = (targets ?? []).map((g) => {
    const target = Number(g.target_kg);
    const f = strengthForecast(strengthPoints(train.sets, g.exercise_id), target, today);
    const current = f.kind === "tooFew" ? 0 : f.current;
    return {
      exerciseId: g.exercise_id, name: byExercise.get(g.exercise_id)?.name ?? "–", target, reached: f.kind === "reached",
      pct: Math.min(100, Math.round((current / target) * 100)),
      headline: f.kind === "reached" ? t("compass.forecast.reached", { current: nf(f.current) })
        : f.kind === "date" ? t("compass.forecast.date", { date: formatDate(`${f.date}T12:00:00Z`, locale) })
        : f.kind === "flat" ? t("compass.forecast.flat", { current: nf(f.current) }) : t("compass.forecast.tooFew"),
      detail: f.kind === "date" ? t("compass.forecast.dateDetail", { current: nf(f.current), perWeek: nf(f.perWeek) }) : null,
    };
  });
  const options = [...byExercise.entries()].filter(([, g]) => g.rows.some((r) => r.kind === "e1rm")).map(([id, g]) => ({ id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name));
  const order = ["e1rm", "max_weight", "max_reps", "max_volume_set"];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("workout.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("workout.records")}</h1>
      {(options.length > 0 || forecasts.length > 0) && <ForecastCard items={forecasts} options={options} />}
      {!byExercise.size ? <EmptyState title={t("workout.noHistory")} /> : [...byExercise.values()].sort((a, b) => a.name.localeCompare(b.name)).map((g) => (
        <Card key={g.name}>
          <CardHeader title={g.name} />
          <CardBody>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {g.rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((r) => (
                <div key={r.kind}>
                  <dt className="text-xs text-fg-3">{t(`workout.recordKinds.${r.kind}` as MessageKey)}</dt>
                  <dd className="tabular-nums">
                    {r.kind === "max_reps" ? `${r.reps}` : `${Number(r.value)} kg`}
                    <span className="ml-1 text-xs text-fg-3">{r.weight_kg != null && r.kind !== "max_weight" ? `(${Number(r.weight_kg)} × ${r.reps})` : ""} {formatDate(r.achieved_at, locale)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
      ))}
      <p className="text-xs text-fg-3">{t("workout.e1rmNote")}</p>
    </div>
  );
}
