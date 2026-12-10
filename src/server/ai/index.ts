import "server-only";
import type { AiFeature } from "@/lib/ai/guard";

/**
 * KI-Assistent – Integrationspunkt (Phase 28).
 *
 * Der Assistent bleibt deaktiviert, solange kein datenschutzkonformer Anbieter ausgewählt, vertraglich (AVV, EU-Verarbeitung,
 * kein Training mit Kundendaten) abgesichert und ausdrücklich freigegeben ist. Es gibt daher bewusst noch keinen
 * Anbieter-Adapter und keine Oberfläche, die eine Funktion vortäuscht.
 *
 * Vorgaben für die spätere Umsetzung:
 * - Aktivierung nur, wenn AI_PROVIDER gesetzt ist, der Super-Admin das Feature Flag `ai.assistant` einschaltet und die
 *   Organisation es aktiviert (Tariffunktion); vollständig abschaltbar.
 * - Vor jeder Übertragung `isProhibitedRequest` prüfen und Inhalte mit `pseudonymize` pseudonymisieren (src/lib/ai/guard.ts);
 *   Gesundheitsdaten (Check-in-Freitexte, Allergien, Bilder) nur nach gesonderter Prüfung und Einwilligung.
 * - Ergebnisse sind immer Entwürfe: Veröffentlichung/Versand erst nach Prüfung und Freigabe durch den Coach.
 * - Protokoll nur mit Funktion, Zeitpunkt und Organisation – keine Eingaben oder Ausgaben.
 */
export interface AiProvider {
  readonly name: string;
  generate(feature: AiFeature, pseudonymizedInput: string): Promise<{ draft: string }>;
}

export function aiStatus(): { available: false; reason: "not_configured" } {
  return { available: false, reason: "not_configured" };
}

/** Liefert derzeit immer null – kein Anbieter freigegeben. */
export function getAiProvider(): AiProvider | null {
  return null;
}
