"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { ExercisePicker, type PickerHit } from "@/components/training/exercise-picker";
import type { ActionState } from "@/lib/action-state";
import { exerciseInfoForStaffAction } from "@/app/app/training/actions";

/** Coach pflegt Alternativen einer Übung (Vorschläge beim Tauschen im Kunden-Training). */
export function ExerciseAlternatives({ exerciseId, items, canEdit, search, addAction, removeAction }: {
  exerciseId: string;
  items: { id: string; exerciseId: string; name: string }[];
  canEdit: boolean;
  search: (q: string, muscle: string | null) => Promise<PickerHit[]>;
  addAction: (input: { exerciseId: string; alternativeId: string }) => Promise<ActionState>;
  removeAction: (form: FormData) => Promise<void>;
}) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3" data-testid="exercise-alternatives">
      <p className="text-sm text-fg-2">{t("trainingTools.swap.coachHint")}</p>
      {items.length === 0 ? <p className="text-sm text-fg-3">{t("trainingTools.swap.coachEmpty")}</p> : (
        <ul className="flex flex-wrap gap-2">
          {items.map((a) => (
            <li key={a.id} className="flex min-w-0 items-center gap-1 rounded-full border border-line bg-surface-2 pl-3">
              <Link href={`/app/training/uebungen/${a.exerciseId}`} className="min-w-0 truncate py-2 text-sm hover:text-gold">{a.name}</Link>
              {canEdit && (
                <button type="button" disabled={pending} aria-label={t("trainingTools.swap.coachRemove", { name: a.name })}
                  className="flex size-11 items-center justify-center rounded-full text-fg-3 hover:text-danger"
                  onClick={() => start(async () => { const f = new FormData(); f.set("id", a.id); f.set("exerciseId", exerciseId); await removeAction(f); router.refresh(); })}>
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      {canEdit && (
        <Button variant="secondary" size="sm" loading={pending} onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden />{t("trainingTools.swap.coachAdd")}
        </Button>
      )}
      <ExercisePicker open={open} onClose={() => setOpen(false)} search={search} loadInfo={exerciseInfoForStaffAction}
        onPick={(hit) => {
          setOpen(false);
          if (hit.id === exerciseId) return;
          start(async () => {
            const res = await addAction({ exerciseId, alternativeId: hit.id });
            setError(res.ok ? null : (res.error ?? "errors.generic"));
            router.refresh();
          });
        }} />
    </div>
  );
}
