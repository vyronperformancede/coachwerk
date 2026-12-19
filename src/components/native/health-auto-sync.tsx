"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { dueForAutoSync } from "@/lib/native/health-sync";
import { healthPlugin, loadPrefs, runHealthSync, savePrefs } from "@/components/native/health-sync-run";
import { useWorkoutLabel } from "@/components/native/health-sync-panel";

/**
 * Unsichtbar im Kundenbereich: In der iPhone-App wird Apple Health beim Öffnen still abgeglichen,
 * höchstens alle 3 Stunden und nur, wenn der Kunde Apple Health verbunden hat. So steht die Erholungsampel
 * morgens beim ersten Öffnen schon fest.
 */
export function HealthAutoSync() {
  const router = useRouter();
  const label = useWorkoutLabel();
  useEffect(() => {
    const prefs = loadPrefs();
    if (!dueForAutoSync(prefs, Date.now())) return;
    let cancelled = false;
    void (async () => {
      const h = await healthPlugin();
      if (!h || cancelled) return;
      savePrefs({ ...prefs, last: Date.now() });
      // Erholungswerte nur, wenn die Erholungsampel (mit Einwilligung) schon mit Apple Health verbunden wurde
      let recoveryOn = false;
      try { recoveryOn = localStorage.getItem("ai1.appleHealth.linked") === "1"; } catch { /* egal */ }
      const r = await runHealthSync(h, { ...prefs, recovery: prefs.recovery && recoveryOn }, { ask: false, label }).catch(() => null);
      if (!cancelled && r && (r.measurements || r.workouts || r.recovery)) router.refresh();
    })();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- nur einmal beim Öffnen
  return null;
}
