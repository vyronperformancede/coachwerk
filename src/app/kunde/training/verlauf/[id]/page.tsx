import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { formatDuration, sessionStats } from "@/lib/workout/tracker-model";
import type { TrackerSet } from "@/lib/workout/tracker-model";
import { pageMetadata } from "@/lib/page-meta";
import { snapshotExerciseName } from "@/lib/exercise-name";
import { circuitTitle, formatSeconds, parseCircuitResults, resultText } from "@/lib/workout/circuit";

export const generateMetadata = () => pageMetadata("training");

export default async function SessionDetailPage({ params }: PageProps<"/kunde/training/verlauf/[id]">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: s } = await supabase.from("workout_sessions").select("*").eq("id", id).eq("client_id", clientId).maybeSingle();
  if (!s) notFound();
  const { data: sets } = await supabase.from("workout_sets").select("*, exercises(name_de, name_en, name_tr)").eq("session_id", id).order("exercise_order").order("set_index");
  const groups = new Map<number, { name: string; sets: NonNullable<typeof sets> }>();
  for (const row of sets ?? []) {
    const g = groups.get(row.exercise_order) ?? { name: snapshotExerciseName(row.exercise_name, row.exercises, locale), sets: [] };
    g.sets.push(row);
    groups.set(row.exercise_order, g);
  }
  const stats = sessionStats({
    exercises: [...groups.values()].map((g) => ({
      sets: g.sets.map((x) => ({ ...x, weight_kg: x.weight_kg === null ? null : Number(x.weight_kg), rpe: null }) as unknown as TrackerSet),
    })) as never,
  });
  const secs = s.finished_at ? Math.max(0, Math.floor((Date.parse(s.finished_at) - Date.parse(s.started_at)) / 1000) - s.paused_seconds) : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training/verlauf" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("workout.history")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{s.title}</h1>
        {s.finished_at && <p className="text-sm text-fg-3">{t("workout.completedAt", { date: formatDateTime(s.finished_at, locale) })}</p>}
      </div>
      <Card className="grid grid-cols-2 gap-4 p-4 text-center sm:grid-cols-4">
        {[[t("workout.duration"), formatDuration(secs)], [t("workout.totalSets"), stats.sets], [t("workout.totalReps"), stats.reps], [t("workout.volume"), `${stats.volume} kg`]].map(([l, v]) => (
          <div key={String(l)}><p className="text-xl font-semibold tabular-nums">{v}</p><p className="text-xs text-fg-3">{l}</p></div>
        ))}
      </Card>
      {parseCircuitResults(s.circuit_results).map((r) => (
        <Card key={r.key} className="border-gold/50 p-4 text-sm" data-testid="history-circuit-result">
          <p className="font-medium text-gold">{circuitTitle(t as never, r)}</p>
          <p className="mt-1 text-base">{resultText(t as never, r)}</p>
          {r.mode !== "emom" && r.round_seconds.length > 0 && (
            <p className="mt-1 text-fg-2">{t("circuit.result.roundTimes")}: <span className="tabular-nums">{r.round_seconds.map((x) => formatSeconds(x)).join(" · ")}</span></p>
          )}
        </Card>
      ))}
      {[...groups.entries()].map(([order, g]) => (
        <Card key={order}>
          <CardHeader title={g.name} />
          <CardBody>
            <ul className="space-y-1 text-sm tabular-nums">
              {g.sets.filter((x) => x.completed).map((x, i) => (
                <li key={x.id} className="flex gap-3">
                  <span className="w-8 text-fg-3">{x.set_type === "warmup" ? t("workout.warmup") : i + 1}</span>
                  <span>{[x.weight_kg != null && `${Number(x.weight_kg)} kg`, x.reps != null && `× ${x.reps}`, x.duration_seconds != null && `${x.duration_seconds} s`, x.distance_m != null && `${x.distance_m} m`].filter(Boolean).join(" ")}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ))}
      {s.perceived_exertion && <p className="text-sm text-fg-2">{t("workout.exertion")}: {s.perceived_exertion}</p>}
      {s.notes && <Card className="p-4 text-sm text-fg-2 whitespace-pre-wrap">{s.notes}</Card>}
    </div>
  );
}
