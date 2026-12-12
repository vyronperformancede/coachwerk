// Prüft eine Umgebung (process.env) vor dem Deployment. Gibt nie Werte aus, nur Befunde.
// Wird von `pnpm env:check` (scripts/check-env.mjs) und Unit-Tests genutzt.

/** @typedef {{ level: "error" | "warn" | "ok", key: string, message: string }} Finding */

const set = (v) => typeof v === "string" && v.trim() !== "";

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ production?: boolean }} [opts]
 * @returns {Finding[]}
 */
export function checkEnv(env, opts = {}) {
  const production = opts.production ?? env.NODE_ENV === "production";
  /** @type {Finding[]} */
  const out = [];
  const err = (key, message) => out.push({ level: "error", key, message });
  const warn = (key, message) => out.push({ level: "warn", key, message });
  const ok = (key, message) => out.push({ level: "ok", key, message });

  // Pflicht
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SITE_URL", "CRON_SECRET"]) {
    if (!set(env[key])) err(key, "fehlt");
  }
  if (set(env.NEXT_PUBLIC_SITE_URL)) {
    if (production && !env.NEXT_PUBLIC_SITE_URL.startsWith("https://")) err("NEXT_PUBLIC_SITE_URL", "muss in Produktion mit https:// beginnen");
    else ok("NEXT_PUBLIC_SITE_URL", "gesetzt");
  }
  if (set(env.NEXT_PUBLIC_SUPABASE_URL) && production && !env.NEXT_PUBLIC_SUPABASE_URL.startsWith("https://")) {
    err("NEXT_PUBLIC_SUPABASE_URL", "muss in Produktion mit https:// beginnen");
  }
  if (set(env.CRON_SECRET) && env.CRON_SECRET.length < 32) err("CRON_SECRET", "mindestens 32 Zeichen");
  if (set(env.SUPABASE_SERVICE_ROLE_KEY) && env.SUPABASE_SERVICE_ROLE_KEY === env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    err("SUPABASE_SERVICE_ROLE_KEY", "darf nicht dem Anon-Key entsprechen");
  }
  // Geheimnisse dürfen nie als NEXT_PUBLIC_* im Browser landen
  for (const key of Object.keys(env)) {
    if (key.startsWith("NEXT_PUBLIC_") && /SECRET|SERVICE_ROLE|PRIVATE|PASSWORD/.test(key)) err(key, "geheimer Wert mit NEXT_PUBLIC_-Präfix");
  }

  // Stripe: nur Testmodus, solange nicht ausdrücklich freigegeben
  const allowLive = env.BILLING_ALLOW_LIVE === "true";
  if (allowLive) warn("BILLING_ALLOW_LIVE", "Live-Zahlungen erlaubt – nur mit ausdrücklicher Freigabe");
  if (set(env.STRIPE_SECRET_KEY)) {
    if (env.STRIPE_SECRET_KEY.startsWith("sk_live_") && !allowLive) err("STRIPE_SECRET_KEY", "Live-Schlüssel ohne Freigabe (wird ignoriert)");
    else if (!/^(sk|rk)_(test|live)_/.test(env.STRIPE_SECRET_KEY)) err("STRIPE_SECRET_KEY", "unbekanntes Format");
    else ok("STRIPE_SECRET_KEY", env.STRIPE_SECRET_KEY.includes("_test_") ? "Testmodus" : "Live");
    if (!set(env.STRIPE_WEBHOOK_SECRET)) warn("STRIPE_WEBHOOK_SECRET", "fehlt – Webhooks werden abgelehnt");
    else if (!/^whsec_/.test(env.STRIPE_WEBHOOK_SECRET)) err("STRIPE_WEBHOOK_SECRET", "unbekanntes Format (erwartet whsec_…)");
    if (!set(env.STRIPE_PORTAL_CONFIGURATION_ID)) warn("STRIPE_PORTAL_CONFIGURATION_ID", "fehlt – Kundenportal nutzt die Standardkonfiguration des Stripe-Kontos");
    else if (!/^bpc_[A-Za-z0-9]+$/.test(env.STRIPE_PORTAL_CONFIGURATION_ID)) err("STRIPE_PORTAL_CONFIGURATION_ID", "unbekanntes Format (erwartet bpc_…)");
    if (set(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)) {
      const sMode = env.STRIPE_SECRET_KEY.includes("_live_") ? "live" : "test";
      const pMode = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.includes("_live_") ? "live" : "test";
      if (sMode !== pMode) err("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "Modus passt nicht zum Secret Key");
    }
  } else warn("STRIPE_SECRET_KEY", "fehlt – Abrechnung deaktiviert");
  if (env.STRIPE_CONNECT_ENABLED === "true") {
    warn("STRIPE_CONNECT_ENABLED", "aktiv – nur nach rechtlicher/steuerlicher Prüfung");
    if (!set(env.STRIPE_CONNECT_WEBHOOK_SECRET)) err("STRIPE_CONNECT_WEBHOOK_SECRET", "fehlt bei aktivem Connect");
  }

  // E-Mail
  if (set(env.SMTP_HOST)) {
    if (!set(env.MAIL_FROM)) err("MAIL_FROM", "fehlt bei gesetztem SMTP_HOST");
    if (set(env.SMTP_USER) !== set(env.SMTP_PASSWORD)) warn("SMTP_USER", "SMTP_USER und SMTP_PASSWORD nur zusammen setzen");
    ok("SMTP_HOST", "E-Mail-Versand aktiv");
  } else (production ? err : warn)("SMTP_HOST", "fehlt – E-Mails bleiben im Ausgang");

  // Push
  const vapid = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].map((k) => set(env[k]));
  if (vapid[0] && vapid[1]) ok("VAPID_PUBLIC_KEY", "Web-Push aktiv");
  else if (vapid[0] || vapid[1]) err("VAPID_PRIVATE_KEY", "VAPID-Schlüssel nur paarweise setzen");
  else warn("VAPID_PUBLIC_KEY", "fehlt – Web-Push deaktiviert");

  // KI-Assistent: Schlüssel allein schaltet nichts frei (Feature Flag, Tarif, Organisation, Einwilligung)
  if (set(env.ANTHROPIC_API_KEY)) ok("ANTHROPIC_API_KEY", "gesetzt – KI-Assistent zusätzlich über Feature Flag module.ai_assistant und Tarif gesteuert");
  else warn("ANTHROPIC_API_KEY", "fehlt – KI-Assistent deaktiviert");

  const hops = env.TRUSTED_PROXY_HOPS;
  if (set(hops) && !/^\d+$/.test(hops)) err("TRUSTED_PROXY_HOPS", "muss eine ganze Zahl sein");
  return out;
}
