"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Info, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Badge } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { MUSCLES } from "@/lib/validation/training";
import { ExerciseInfoDialog, type ExerciseInfoData } from "@/components/training/exercise-info-dialog";

export interface PickerHit { id: string; name: string; measure: string; primary_muscle: string; equipment: string; custom: boolean; slug?: string | null }

/**
 * Übungsauswahl. Jeder Tipp ruft `onPick` auf; ob das Fenster danach schließt, entscheidet der Aufrufer
 * (Workout-Tracker: schließen; Planer: offen für mehrere Übungen). Mit `inWorkout` (Übungs-ID → Anzahl) zeigt die Liste dauerhaft, was bereits im Training ist,
 * damit niemand versehentlich dieselbe Übung mehrfach hinzufügt. Mit `loadInfo` bekommt jede Zeile einen Info-Knopf (i)
 * mit Beschreibung, Ausführung und häufigen Fehlern, ohne die Übung hinzuzufügen.
 */
export function ExercisePicker({ open, onClose, onPick, search, inWorkout, loadInfo }: {
  open: boolean; onClose: () => void; onPick: (hit: PickerHit) => void; search: (q: string, muscle: string | null) => Promise<PickerHit[]>;
  inWorkout?: Record<string, number>; loadInfo?: (exerciseId: string) => Promise<ExerciseInfoData | null>;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState("");
  const [hits, setHits] = useState<PickerHit[]>([]);
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<string | null>(null);
  const [info, setInfo] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => start(async () => setHits(await search(q, muscle || null))), 250);
    return () => clearTimeout(id);
  }, [q, muscle, open, search]);

  // Info-Dialog bewusst neben (nicht in) dem Auswahl-Dialog: Reacts onClose würde sonst bis zur Auswahl durchgereicht.
  return (
    <>
    <dialog ref={ref} onClose={onClose} aria-labelledby="picker-title"
      className="m-auto w-[min(640px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      <div className="flex items-center justify-between border-b border-line p-4">
        <h2 id="picker-title" className="font-semibold">{t("training.editor.pickerTitle")}</h2>
        <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="grid gap-2 p-4 sm:grid-cols-[1fr_180px]">
        <label className="sr-only" htmlFor="picker-q">{t("training.searchExercises")}</label>
        <Input id="picker-q" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("training.searchExercises")} />
        <label className="sr-only" htmlFor="picker-m">{t("training.muscle")}</label>
        <Select id="picker-m" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
          <option value="">{t("training.muscle")}</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{t(`training.muscles.${m}` as MessageKey)}</option>)}
        </Select>
      </div>
      <ul className="max-h-[55vh] overflow-y-auto px-2 pb-4" aria-busy={pending}>
        {!pending && hits.length === 0 && <li className="p-4 text-sm text-fg-3">{t("training.noExercises")}</li>}
        {hits.map((h) => (
          <li key={h.id} className="flex items-center gap-1">
            <button type="button" onClick={() => {
              onPick(h); setAdded(h.id); setTimeout(() => setAdded(null), 1200);
            }}
              className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2">
              <span className="min-w-0">
                <span className="block text-sm text-fg">{h.name}</span>
                <span className="block text-xs text-fg-3">{t(`training.muscles.${h.primary_muscle}` as MessageKey)} · {t(`training.equipments.${h.equipment}` as MessageKey)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {inWorkout?.[h.id] ? (
                  <Badge tone="success">{inWorkout[h.id] > 1 ? t("training.pickerInWorkoutCount", { count: inWorkout[h.id] }) : t("training.pickerInWorkout")}</Badge>
                ) : added === h.id ? <Badge tone="success">✓</Badge> : null}
                {h.custom && <Badge tone="gold">{t("training.customBadge")}</Badge>}
              </span>
            </button>
            {loadInfo && (
              <button type="button" onClick={() => setInfo({ id: h.id, name: h.name })} data-testid="picker-info-open"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:bg-surface-2 hover:text-gold"
                aria-label={t("training.pickerInfo", { name: h.name })}>
                <Info className="size-5" aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
    </dialog>
    {loadInfo && <ExerciseInfoDialog exercise={info} onClose={() => setInfo(null)} load={loadInfo} />}
    </>
  );
}
