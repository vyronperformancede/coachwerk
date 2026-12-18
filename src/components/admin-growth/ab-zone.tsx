"use client";

import { useEffect, type ReactNode } from "react";

/** Zählt einen Aufruf der Variante und Klicks auf „Registrieren“-Links darin (ohne Cookie, ohne Personendaten). */
export function AbZone({ experiment, variant, children }: { experiment: string; variant: "a" | "b"; children: ReactNode }) {
  useEffect(() => { send(experiment, variant, "view"); }, [experiment, variant]);
  return (
    <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest('a[href^="/registrieren"]')) send(experiment, variant, "click"); }}>
      {children}
    </div>
  );
}

function send(key: string, variant: string, event: "view" | "click") {
  const body = JSON.stringify({ key, variant, event });
  if (navigator.sendBeacon?.(("/api/ab"), new Blob([body], { type: "application/json" }))) return;
  void fetch("/api/ab", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
}
