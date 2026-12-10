"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

/**
 * Registriert den Service Worker (nur im Produktionsbuild) und bietet Updates an:
 * Liegt eine neue Version bereit, kann sie per Klick aktiviert werden (Seite lädt neu).
 */
const UPDATE_FLAG = "cw_sw_update";

export function PwaProvider() {
  const { t } = useT();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Nur nach bestätigtem Update neu laden – nicht bei der Erstinstallation (clients.claim), sonst gingen Eingaben verloren
    let reloading = false;
    const onController = () => { if (sessionStorage.getItem(UPDATE_FLAG) && !reloading) { reloading = true; sessionStorage.removeItem(UPDATE_FLAG); window.location.reload(); } };
    navigator.serviceWorker.addEventListener("controllerchange", onController);
    let registration: ServiceWorkerRegistration | undefined;
    const track = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
        });
      });
    };
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then((reg) => { registration = reg; track(reg); }).catch(() => {});
    const onVisible = () => { if (document.visibilityState === "visible") registration?.update().catch(() => {}); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onController);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!waiting) return null;
  return (
    <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-gold/40 bg-surface p-3 text-sm shadow-lg lg:bottom-6">
      <span>{t("pwa.updateAvailable")}</span>
      <Button size="sm" onClick={() => { sessionStorage.setItem(UPDATE_FLAG, "1"); waiting.postMessage("SKIP_WAITING"); }}>{t("pwa.updateNow")}</Button>
    </div>
  );
}
