"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { nativePush } from "@/lib/native/push";

/**
 * In der iOS-App: Tippen auf eine Push-Mitteilung öffnet die verlinkte Seite (nur interne Pfade).
 * Sitzt im Root-Layout – darf niemals werfen, sonst zeigt Next.js die globale Fehlerseite.
 */
export function NativeBridge() {
  const router = useRouter();
  useEffect(() => {
    let remove: (() => unknown) | null = null;
    try {
      const p = nativePush();
      if (!p || typeof p.addListener !== "function") return;
      const handle = p.addListener("pushNotificationActionPerformed", (a) => {
        try {
          const url = a?.notification?.data?.url;
          if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) router.push(url);
        } catch { /* ignorieren */ }
      });
      Promise.resolve(handle).then((l) => { remove = typeof l?.remove === "function" ? () => l.remove() : null; }).catch(() => {});
    } catch { /* App ohne Push-Plugin: nichts tun */ }
    return () => { try { void remove?.(); } catch { /* ignorieren */ } };
  }, [router]);
  return null;
}
