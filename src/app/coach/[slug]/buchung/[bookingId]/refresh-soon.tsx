"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Lädt die Bestätigungsseite einige Male neu, bis die Zahlung bestätigt ist (Webhook kann einige Sekunden brauchen). */
export function RefreshSoon() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => { if (++n > 12) clearInterval(id); else router.refresh(); }, 4000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
