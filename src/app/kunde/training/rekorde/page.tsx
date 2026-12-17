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
  const order = ["e1rm", "max_weight", "max_reps", "max_volume_set"];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("workout.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("workout.records")}</h1>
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
