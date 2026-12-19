"use client";

import { useEffect, useRef } from "react";
import { a1, a1Safe, type TimerActivity } from "@/lib/native/a1";

/**
 * iPhone-App: zeigt einen laufenden Timer als Live-Aktivität (Sperrbildschirm + Dynamic Island).
 * `activity = null` beendet sie. Im Browser und in älteren App-Versionen passiert nichts.
 */
export function useLiveActivity(activity: TimerActivity | null, opts: { persist?: TimerActivity["kind"] } = {}) {
  const id = useRef<string | null>(null);
  const started = useRef(false);
  const key = activity ? JSON.stringify(activity) : "";

  useEffect(() => {
    if (!a1()) return;
    if (!activity) {
      // Dauerhafte Aktivität (Fasten): auch eine aus einem früheren Seitenbesuch beenden
      if (opts.persist && !started.current) void a1Safe((p) => p.endActivity({ kind: opts.persist }));
      if (started.current) { started.current = false; void a1Safe((p) => p.endActivity({ id: id.current ?? undefined })); id.current = null; }
      return;
    }
    if (!started.current) {
      started.current = true;
      void a1Safe((p) => p.startActivity(activity)).then((r) => { id.current = r?.id ?? null; });
    } else {
      void a1Safe((p) => p.updateActivity({ ...activity, id: id.current ?? undefined }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key fasst activity zusammen
  }, [key]);

  // Seite verlassen: Aktivität beenden (außer dauerhafte wie Fasten)
  const persist = !!opts.persist;
  useEffect(() => () => { if (started.current && !persist) void a1Safe((p) => p.endActivity({ id: id.current ?? undefined })); }, [persist]);
}
