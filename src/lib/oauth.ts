/** Anbieter für die Anmeldung per Google/Apple (Supabase Auth OAuth). Schalter: feature_flags 'auth.oauth_<anbieter>'. */
export const OAUTH_PROVIDERS = ["google", "apple"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/** Merkt die auf der Registrierungsseite gewählte Kontoart über den Umweg zum Anbieter (10 Minuten). */
export const SIGNUP_INTENT_COOKIE = "cw_signup_type";

export function isOAuthProvider(v: unknown): v is OAuthProvider {
  return typeof v === "string" && (OAUTH_PROVIDERS as readonly string[]).includes(v);
}

/** Aktive Anbieter aus der RPC-Antwort, in fester Reihenfolge. */
export function parseProviders(raw: unknown): OAuthProvider[] {
  if (!Array.isArray(raw)) return [];
  return OAUTH_PROVIDERS.filter((p) => raw.includes(p));
}

/** Link zum Start der Anmeldung beim Anbieter. */
export function oauthStartHref(provider: OAuthProvider, opts: { next?: string; accountType?: "coach" | "self" } = {}): string {
  const q = new URLSearchParams();
  if (opts.next) q.set("next", opts.next);
  if (opts.accountType) q.set("art", opts.accountType);
  const s = q.toString();
  return `/auth/oauth/${provider}${s ? `?${s}` : ""}`;
}
