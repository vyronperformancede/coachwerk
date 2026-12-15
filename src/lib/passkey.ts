/** Passkeys (WebAuthn über Supabase Auth). Schalter: feature_flags 'auth.passkey'. */

/** Ziel nach erfolgreicher Passkey-Anmeldung: Server prüft Sperre, Registrierung und 2FA. */
export function passkeyDoneHref(next?: string): string {
  return next ? `/auth/passkey?next=${encodeURIComponent(next)}` : "/auth/passkey";
}

/** Gerätename als Vorschlag für die Liste („iPhone · Safari“), ohne Versionsnummern. */
export function passkeyDeviceName(ua: string): string {
  const device =
    /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) ? "iPad"
    : /Android/.test(ua) ? "Android"
    : /Macintosh|Mac OS X/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows"
    : /Linux/.test(ua) ? "Linux"
    : "";
  const browser =
    /Edg\//.test(ua) ? "Edge"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /Chrome|CriOS/.test(ua) ? "Chrome"
    : /Safari/.test(ua) ? "Safari"
    : "";
  return [device, browser].filter(Boolean).join(" · ") || "Passkey";
}

export type PasskeyErrorKey = "cancelled" | "duplicate" | "unsupported" | "failed";

/** Fehler aus signInWithPasskey/registerPasskey auf eine Meldung abbilden. */
export function passkeyErrorKey(error: unknown): PasskeyErrorKey {
  const e = error as { code?: string; name?: string; message?: string; cause?: { name?: string } } | null;
  const name = e?.cause?.name ?? e?.name;
  if (e?.code === "ERROR_CEREMONY_ABORTED" || name === "NotAllowedError" || name === "AbortError") return "cancelled";
  if (e?.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || name === "InvalidStateError") return "duplicate";
  if (/does not support WebAuthn/i.test(e?.message ?? "") || name === "NotSupportedError") return "unsupported";
  return "failed";
}
