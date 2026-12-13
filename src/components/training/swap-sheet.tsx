"use client";

import { useEffect, useState } from "react";
import { Search, Video } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import type { PickerHit } from "@/components/training/exercise-picker";
import { ToolDialog } from "./tool-dialog";

export interface SwapVideo { kind: "upload" | "link"; src: string }
interface Suggestions { coach: PickerHit[]; similar: PickerHit[]; videos: Record<string, SwapVideo> }

/** „Übung tauschen“: Coach-Alternativen zuerst, dann ähnliche Übungen; Volltextsuche als Ausweg. */
export function SwapSheet({ exercise, onClose, onPick, onSearchAll, load }: {
  exercise: { id: string | null; name: string } | null;
  onClose: () => void;
  onPick: (hit: PickerHit, video: SwapVideo | null) => void;
  onSearchAll: () => void;
  load: (exerciseId: string) => Promise<Suggestions>;
}) {
  const { t } = useT();
  const [data, setData] = useState<Suggestions | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const id = exercise?.id ?? null;
  if (id !== loadedFor) { setLoadedFor(id); setData(null); }

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    load(id).then((d) => { if (!cancelled) setData(d); }).catch(() => { if (!cancelled) setData({ coach: [], similar: [], videos: {} }); });
    return () => { cancelled = true; };
  }, [id, load]);

  const list = (title: string, hits: PickerHit[]) => (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-fg-2">{title}</h3>
      <ul className="space-y-1">
        {hits.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => onPick(h, data?.videos[h.id] ?? null)}
              className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-left hover:border-gold">
              <span className="min-w-0">
                <span className="block truncate font-medium">{h.name}</span>
                <span className="block truncate text-xs text-fg-3">
                  {t(`training.muscles.${h.primary_muscle}` as MessageKey)} · {t(`training.equipments.${h.equipment}` as MessageKey)}
                </span>
              </span>
              {data?.videos[h.id] && <span className="flex shrink-0 items-center gap-1 text-xs text-gold"><Video className="size-4" aria-hidden />{t("trainingTools.swap.hasVideo")}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <ToolDialog open={exercise !== null} onClose={onClose} title={t("trainingTools.swap.title")}>
      <div className="space-y-4" data-testid="swap-sheet">
        <p className="text-sm text-fg-2">{t("trainingTools.swap.lead")}</p>
        {exercise && <p className="text-sm text-fg-3">{t("trainingTools.swap.original", { name: exercise.name })}</p>}
        {id && !data && <p className="text-sm text-fg-3" role="status">{t("trainingTools.swap.loading")}</p>}
        {data && data.coach.length > 0 && list(t("trainingTools.swap.fromCoach"), data.coach)}
        {data && (data.similar.length > 0 ? list(t("trainingTools.swap.similar"), data.similar)
          : data.coach.length === 0 && <p className="text-sm text-fg-3">{t("trainingTools.swap.noneSimilar")}</p>)}
        <Button variant="secondary" className="w-full" onClick={onSearchAll}><Search className="size-4" aria-hidden />{t("trainingTools.swap.searchAll")}</Button>
      </div>
    </ToolDialog>
  );
}
