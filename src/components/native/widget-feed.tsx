"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { a1, a1Safe } from "@/lib/native/a1";
import { createWidgetTokenAction, loadWidgetDataAction } from "@/server/widget-data";

const MIN_GAP_MS = 60_000;
let last = 0;

/**
 * iPhone-App: hält die Widgets (Home- und Sperrbildschirm) und die Siri-Antwort „Kalorien übrig“ aktuell.
 * Läuft beim Öffnen, beim Zurückkehren in die App und nach Seitenwechseln, höchstens einmal pro Minute.
 */
export function WidgetFeed() {
  const pathname = usePathname();
  useEffect(() => {
    if (!a1()) return;
    const push = () => {
      if (Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      void loadWidgetDataAction().then(async (data) => {
        await a1Safe((p) => (data ? p.setWidgetData({ data }) : p.clearWidgetData()));
        if (!data?.owner) return;
        // Schlüssel für Widget-Knöpfe: nur anlegen, wenn die App sie kann und noch keiner für dieses Konto da ist
        const info = await a1Safe((p) => p.info());
        if (!info?.widgetActions || info.widgetOwner === data.owner) return;
        const created = await createWidgetTokenAction();
        if (created) await a1Safe((p) => p.setWidgetToken(created));
      }).catch(() => {});
    };
    push();
    const onVisible = () => { if (document.visibilityState === "visible") push(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pathname]);
  return null;
}
