"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/feedback";
import { ToolDialog } from "@/components/training/tool-dialog";

export type ExerciseInfoData = { description: string | null; instructions: string[]; mistakes: string[]; rehab: boolean };

/** Info zur Übung im Training: Beschreibung, Ausführung und häufige Fehler in der Sprache der Oberfläche. */
export function ExerciseInfoDialog({ exercise, onClose, load }: {
  exercise: { id: string; name: string } | null;
  onClose: () => void;
  load: (exerciseId: string) => Promise<ExerciseInfoData | null>;
}) {
  const { t } = useT();
  const [cache, setCache] = useState<Record<string, ExerciseInfoData | "error">>({});
  const id = exercise?.id;
  const entry = id ? cache[id] : undefined;
  useEffect(() => {
    if (!id || entry) return;
    let alive = true;
    load(id).then(
      (info) => { if (alive) setCache((c) => ({ ...c, [id]: info ?? { description: null, instructions: [], mistakes: [], rehab: false } })); },
      () => { if (alive) setCache((c) => ({ ...c, [id]: "error" })); },
    );
    return () => { alive = false; };
  }, [id, entry, load]);

  const empty = entry && entry !== "error" && !entry.description && !entry.instructions.length && !entry.mistakes.length;
  return (
    <ToolDialog open={!!exercise} onClose={onClose} title={exercise?.name ?? t("workout.exerciseInfo")}>
      <div className="space-y-4 text-sm" data-testid="exercise-info" aria-live="polite">
        {!entry && <p className="text-fg-3">{t("workout.exerciseInfoLoading")}</p>}
        {entry === "error" && <Alert tone="warning">{t("workout.exerciseInfoError")}</Alert>}
        {empty && <p className="text-fg-3">{t("workout.exerciseInfoEmpty")}</p>}
        {entry && entry !== "error" && (
          <>
            {entry.rehab && <Alert tone="info">{t("training.rehabNotice")}</Alert>}
            {entry.description && <p className="text-fg-2">{entry.description}</p>}
            {entry.instructions.length > 0 && (
              <section>
                <h3 className="mb-1 font-semibold">{t("training.instructions")}</h3>
                <ol className="list-decimal space-y-1 pl-5 text-fg-2">{entry.instructions.map((s, i) => <li key={i}>{s}</li>)}</ol>
              </section>
            )}
            {entry.mistakes.length > 0 && (
              <section>
                <h3 className="mb-1 font-semibold">{t("training.mistakes")}</h3>
                <ul className="list-disc space-y-1 pl-5 text-fg-2">{entry.mistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
              </section>
            )}
          </>
        )}
      </div>
    </ToolDialog>
  );
}
