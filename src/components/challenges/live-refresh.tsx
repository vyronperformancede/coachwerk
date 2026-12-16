"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Live-Rangliste: lädt die Server-Daten alle `seconds` Sekunden neu, aber nur solange der Tab sichtbar ist.
 * Kein Realtime-Kanal nötig – die Werte stammen aus vielen Tabellen (Trainings, Aktivitäten, Schritte …).
 */
export function LiveRefresh({ seconds = 30, label, hint }: { seconds?: number; label: string; hint: string }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (!timer) timer = setInterval(() => router.refresh(), seconds * 1000); };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    const onVis = () => { if (document.visibilityState === "visible") { router.refresh(); start(); } else stop(); };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVis);
    return () => { stop(); document.removeEventListener("visibilitychange", onVis); };
  }, [router, seconds]);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs text-fg-2" title={hint} data-testid="live-badge">
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-success" />
      </span>
      {label}<span className="sr-only"> – {hint}</span>
    </span>
  );
}
