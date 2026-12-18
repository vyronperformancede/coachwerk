"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { nativePush } from "@/lib/native/push";

/** In der iOS-App: Tippen auf eine Push-Mitteilung öffnet die verlinkte Seite (nur interne Pfade). */
export function NativeBridge() {
  const router = useRouter();
  useEffect(() => {
    const p = nativePush();
    if (!p) return;
    let remove: (() => Promise<void>) | null = null;
    void p.addListener("pushNotificationActionPerformed", (a) => {
      const url = a.notification.data?.url;
      if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) router.push(url);
    }).then((l) => { remove = l.remove; });
    return () => { void remove?.(); };
  }, [router]);
  return null;
}
