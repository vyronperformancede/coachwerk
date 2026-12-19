"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { useT } from "@/i18n/client";
import { loadLivePulseAction, type LivePulse } from "@/server/live-pulse";

/** Coach: Puls live von der Apple Watch des Kunden während eines Trainings (alle 10 Sekunden aktualisiert). */
export function LivePulseBadge({ clientId }: { clientId: string }) {
  const { t } = useT();
  const [pulse, setPulse] = useState<LivePulse | null>(null);

  useEffect(() => {
    let stop = false;
    const load = () => { if (document.visibilityState === "visible") void loadLivePulseAction(clientId).then((p) => { if (!stop) setPulse(p); }).catch(() => {}); };
    load();
    const id = setInterval(load, 10_000);
    return () => { stop = true; clearInterval(id); };
  }, [clientId]);

  if (!pulse) return null;
  const minutes = pulse.minutes;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-danger/50 bg-danger/10 px-2.5 py-0.5 text-sm font-medium text-danger" data-testid="live-pulse"
      title={t("healthSync.live.hint")}>
      <Heart className="size-3.5 animate-pulse fill-current" aria-hidden />
      {t("healthSync.live.bpm", { bpm: String(pulse.bpm) })}
      {minutes != null && <span className="text-xs font-normal text-fg-2">· {t("healthSync.live.since", { minutes: String(minutes) })}</span>}
    </span>
  );
}
