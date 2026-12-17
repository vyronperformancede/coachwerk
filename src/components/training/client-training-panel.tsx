import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { endAssignmentAction } from "@/app/app/training/actions";
import { AssignProgramForm } from "./assign-program-form";
import { exerciseName } from "@/lib/exercise-name";
import { circuitTitle, formatSeconds, parseCircuitResults, resultText } from "@/lib/workout/circuit";

/** Trainingsbereich auf der Kunden-Detailseite (Zuweisung, letzte Trainings, Rekorde). */
export async function ClientTrainingPanel({ clientId, canManage }: { clientId: string; canManage: boolean }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: assignments }, { data: programs }, { data: sessions }, { data: prs }] = await Promise.all([
    supabase.from("program_assignments").select("id, status, start_date, end_date, repeat, workout_programs(id, name)").eq("client_id", clientId)
      .in("status", ["scheduled", "active", "paused"]).order("start_date", { ascending: false }),
    canManage
      ? supabase.from("workout_programs").select("id, name, is_template, client_id").is("archived_at", null)
          .or(`client_id.is.null,client_id.eq.${clientId}`).order("is_template", { ascending: false }).order("name").limit(200)
      : Promise.resolve({ data: [] as { id: string; name: string; is_template: boolean; client_id: string | null }[] }),
    supabase.from("workout_sessions").select("id, title, status, started_at, finished_at, circuit_results").eq("client_id", clientId)
      .in("status", ["completed", "in_progress", "paused"]).order("started_at", { ascending: false }).limit(5),
    supabase.from("personal_records").select("kind, value, weight_kg, reps, achieved_at, exercises(name_de, name_en, name_tr)").eq("client_id", clientId)
      .eq("kind", "e1rm").order("value", { ascending: false }).limit(6),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Card>
      <CardHeader title={t("training.assign.title")}
        action={<Link href={`/app/kunden/${clientId}/training-analyse`} className="text-sm text-gold hover:underline">{t("trainingStats.open")}</Link>} />
      <CardBody className="space-y-5">
        {!assignments?.length ? (
          <p className="text-sm text-fg-3">{t("training.assign.none")}</p>
        ) : (
          <ul className="space-y-2">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
                <div>
                  <Link href={`/app/training/${a.workout_programs?.id}`} className="font-medium hover:text-gold">{a.workout_programs?.name}</Link>
                  <p className="text-xs text-fg-3">
                    {formatDate(a.start_date, locale)}{a.end_date ? ` – ${formatDate(a.end_date, locale)}` : ""}{a.repeat ? " · ↻" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={a.status === "active" ? "success" : "neutral"}>{t(`training.assign.status.${a.status}` as MessageKey)}</Badge>
                  {canManage && (
                    <form action={endAssignmentAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="clientId" value={clientId} />
                      <Button type="submit" size="sm" variant="ghost">{t("training.assign.end")}</Button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {canManage && !!programs?.length && <AssignProgramForm clientId={clientId} programs={programs} defaultDate={today} />}

        <div>
          <h3 className="mb-2 text-sm font-medium text-fg">{t("training.assign.recentSessions")}</h3>
          {!sessions?.length ? <p className="text-sm text-fg-3">{t("training.assign.noSessions")}</p> : (
            <ul className="space-y-1 text-sm">
              {sessions.map((s) => (
                <li key={s.id}>
                  <div className="flex justify-between gap-2">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{s.title}</span>
                    <span className="shrink-0 text-fg-3">{formatDateTime(s.finished_at ?? s.started_at, locale)}</span>
                  </div>
                  {parseCircuitResults(s.circuit_results).map((r) => (
                    <p key={r.key} className="text-xs text-fg-2" data-testid="coach-circuit-result">
                      <span className="font-medium text-gold">{circuitTitle(t as never, r)}:</span>{" "}
                      {resultText(t as never, r)}
                      {r.mode !== "emom" && r.round_seconds.length > 1 && (
                        <span className="text-fg-3"> · {t("circuit.result.roundTimes")}: <span className="tabular-nums">{r.round_seconds.map((x) => formatSeconds(x)).join(" / ")}</span></span>
                      )}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>

        {!!prs?.length && (
          <div>
            <h3 className="mb-2 text-sm font-medium text-fg">{t("training.assign.prs")}</h3>
            <ul className="space-y-1 text-sm">
              {prs.map((p, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>{exerciseName(p.exercises, locale)}</span>
                  <span className="tabular-nums text-fg-2">{Number(p.value)} kg <span className="text-fg-3">({Number(p.weight_kg)} × {p.reps})</span></span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-fg-3">{t("workout.e1rmNote")}</p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
