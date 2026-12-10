import type { Instrumentation } from "next";

/**
 * Serverfehler für das Fehlerprotokoll im Super-Admin-Bereich.
 * Gespeichert werden nur Routenmuster (z. B. /app/kunden/[id]), Fehlertyp, Digest, Methode und Kontext –
 * keine Fehlermeldungen, URLs mit Parametern, Header oder Nutzerdaten.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return;
    const kind = err instanceof Error ? err.name.slice(0, 60) : "Unknown";
    const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest).slice(0, 40) : null;
    const method = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(request.method) ? request.method : null;
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    await db.from("error_events").insert({ route: context.routePath.slice(0, 200), kind, digest, method, context: context.routeType });
  } catch {
    // Fehlerprotokollierung darf nie selbst Fehler auslösen
  }
};
