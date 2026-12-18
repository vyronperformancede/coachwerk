import "server-only";
import { headers } from "next/headers";

/** User-Agent-Zusatz der iOS-App (mobile/capacitor.config.ts → ios.appendUserAgent). */
export const NATIVE_APP_UA = "A-I-1-iOS";

export const isNativeAppUserAgent = (ua: string | null | undefined) => !!ua && ua.includes(NATIVE_APP_UA);

/**
 * Kommt die Anfrage aus der iOS-App? Dort keine Käufe/Abo-Änderungen über Stripe anbieten
 * (App-Store-Richtlinie 3.1.1) und keine Google-Anmeldung (Google sperrt eingebettete WebViews).
 * Nur für die Darstellung – kein Sicherheitsmerkmal, der User-Agent ist frei wählbar.
 */
export async function isNativeAppRequest(): Promise<boolean> {
  return isNativeAppUserAgent((await headers()).get("user-agent"));
}
