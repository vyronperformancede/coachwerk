"use server";

import { demoBlocked } from "@/server/demo";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { isRateLimited, rateLimit, recordHit } from "@/lib/rate-limit";
import { clientIp, safeNext } from "@/lib/request";
import { getLocale } from "@/i18n/server";
import { completeSignupSchema, emailSchema, loginSchema, passwordSchema, registerSchema } from "@/lib/validation/auth";
import type { ActionState } from "@/lib/action-state";
import { normalizeReferralCode } from "@/lib/growth";
import { SIGNUP_INTENT_COOKIE } from "@/lib/oauth";
import { requireUser } from "@/server/auth";
import { cleanUtm, isSignupSource } from "@/lib/admin-insights";

/** Herkunft eines neuen Kontos (freiwillige Angabe und UTM-Werte des Registrierungslinks); nur bekannte Werte. */
function signupAttribution(form: FormData) {
  const source = form.get("signupSource");
  return {
    ...(isSignupSource(source) ? { signup_source: source } : {}),
    ...(cleanUtm(form.get("utm_source")) ? { utm_source: cleanUtm(form.get("utm_source")) } : {}),
    ...(cleanUtm(form.get("utm_medium")) ? { utm_medium: cleanUtm(form.get("utm_medium")) } : {}),
    ...(cleanUtm(form.get("utm_campaign"), 60) ? { utm_campaign: cleanUtm(form.get("utm_campaign"), 60) } : {}),
  };
}

export async function loginAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  // Zwei Ebenen: pro IP (geteilte Anschlüsse, z. B. Studio-WLAN) und pro Konto (gezieltes Durchprobieren)
  if (!rateLimit(`login:${ip}`, 30, 60_000)) return { error: "errors.rateLimited" };
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "errors.invalidCredentials", data: { email: String(form.get("email") ?? "") } };
  // Pro Konto zählen nur Fehlversuche (10 in 15 Minuten)
  const acctKey = `login:acct:${parsed.data.email.toLowerCase()}`;
  if (isRateLimited(acctKey, 10, 15 * 60_000)) return { error: "errors.rateLimited" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    recordHit(acctKey);
    const key = error.code === "email_not_confirmed" ? "errors.emailNotConfirmed" : error.code === "user_banned" ? "errors.accountLocked" : "errors.invalidCredentials";
    return { error: key, data: { email: parsed.data.email } };
  }
  // Durch die Plattform gesperrte Konten
  if ((await supabase.rpc("my_account_locked")).data === true) {
    await supabase.auth.signOut();
    return { error: "errors.accountLocked", data: { email: parsed.data.email } };
  }
  // MFA erforderlich? (AAL2 nötig, wenn Faktor registriert)
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const next = safeNext(form.get("next"), "/app");
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect(`/login/mfa?next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function registerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!rateLimit(`register:${ip}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  const raw = Object.fromEntries(["fullName", "email", "password", "passwordConfirm", "adult", "terms", "accountType"].map((k) => [k, form.get(k) ?? undefined]));
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fieldErrors[field] =
        field === "email" ? "errors.invalidEmail"
        : field === "password" ? "errors.passwordTooShort"
        : field === "passwordConfirm" ? "errors.passwordMismatch"
        : field === "fullName" ? "errors.nameRequired"
        : field === "adult" ? "errors.adultRequired"
        : "common.required";
    }
    return { error: "errors.validation", fieldErrors, data: { fullName: String(raw.fullName ?? ""), email: String(raw.email ?? "") } };
  }
  const next = safeNext(form.get("next"), "/onboarding");
  const supabase = await createClient();
  // Kontoart: Einladungen (Kunden eines Coaches) bekommen keine; „self“ nur bei aktivem Schalter (DB prüft zusätzlich).
  const invited = next.startsWith("/einladung");
  let accountType: "coach" | "self" | undefined = invited ? undefined : parsed.data.accountType;
  if (accountType === "self") {
    const { data: enabled } = await supabase.rpc("self_tracking_signup_enabled");
    if (enabled !== true) accountType = "coach";
  }
  // Empfehlungscode: Format hier, Gültigkeit/Selbstempfehlung prüft die Datenbank (private.handle_new_user)
  const referralCode = invited ? null : normalizeReferralCode(form.get("ref"));
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName, adult_confirmed: true, terms_accepted: true, locale: await getLocale(),
        ...(accountType ? { account_type: accountType } : {}),
        ...(referralCode ? { referral_code: referralCode } : {}),
        ...(invited ? {} : signupAttribution(form)),
      },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?art=registrierung&next=${encodeURIComponent(next)}`,
    },
  });
  // Keine Auskunft darüber, ob die Adresse bereits existiert (Enumeration-Schutz).
  if (error && error.code !== "user_already_exists") {
    return { error: error.code === "weak_password" ? "errors.passwordTooShort" : "errors.generic", data: { fullName: parsed.data.fullName, email: parsed.data.email } };
  }
  return { ok: true, data: { email: parsed.data.email } };
}

/** Registrierung nach Google/Apple abschließen: Volljährigkeit, Rechtstexte, Kontoart, Empfehlungscode (DB prüft alles erneut). */
export async function completeSocialSignupAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const ip = await clientIp();
  if (!rateLimit(`complete-signup:${ip}`, 10, 10 * 60_000)) return { error: "errors.rateLimited" };
  const raw = Object.fromEntries(["fullName", "adult", "terms", "accountType"].map((k) => [k, form.get(k) ?? undefined]));
  const parsed = completeSignupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fieldErrors[field] = field === "fullName" ? "errors.nameRequired" : field === "adult" ? "errors.adultRequired" : "common.required";
    }
    return { error: "errors.validation", fieldErrors, data: { fullName: String(raw.fullName ?? "") } };
  }
  const next = safeNext(form.get("next"), "/onboarding");
  const invited = next.startsWith("/einladung");
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_social_signup", {
    p_full_name: parsed.data.fullName,
    p_account_type: parsed.data.accountType,
    p_adult: true,
    p_terms: true,
    p_referral_code: invited ? undefined : (normalizeReferralCode(form.get("ref")) ?? undefined),
    p_invited: invited,
  });
  if (error && error.message !== "signup_not_pending") return { error: "errors.generic", data: { fullName: parsed.data.fullName } };
  // Herkunft (freiwillig); Fehler hier dürfen den Abschluss nicht verhindern
  const attribution = invited ? {} : signupAttribution(form);
  if (Object.keys(attribution).length) {
    await supabase.rpc("record_signup_source", {
      p_source: attribution.signup_source ?? "", p_utm_source: attribution.utm_source ?? undefined,
      p_utm_medium: attribution.utm_medium ?? undefined, p_utm_campaign: attribution.utm_campaign ?? undefined,
    }).then(() => null, () => null);
  }
  (await cookies()).delete(SIGNUP_INTENT_COOKIE);
  redirect(invited ? next : "/onboarding");
}

export async function forgotPasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ip = await clientIp();
  if (!rateLimit(`forgot:${ip}`, 5, 10 * 60_000)) return { error: "errors.rateLimited" };
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { fieldErrors: { email: "errors.invalidEmail" } };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/passwort-neu`,
  });
  return { ok: true };
}

export async function resetPasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success) return { fieldErrors: { password: "errors.passwordTooShort" } };
  if (form.get("password") !== form.get("passwordConfirm")) return { fieldErrors: { passwordConfirm: "errors.passwordMismatch" } };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: "errors.generic" };
  return { ok: true };
}

export async function verifyMfaAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "auth.mfa.invalidCode" };
  const ip = await clientIp();
  if (!rateLimit(`mfa:${ip}`, 10, 60_000)) return { error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/app");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: "auth.mfa.invalidCode" };
  redirect(safeNext(form.get("next"), "/app"));
}
