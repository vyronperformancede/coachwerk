import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { RegisterForm } from "./register-form";
import { activeReferral, ReferralNotice } from "@/components/growth/referral-notice";
import { PromoBanner } from "@/components/billing/promo-banner";
import { parseProviders } from "@/lib/oauth";
import { isNativeAppRequest } from "@/server/native-app";
import { siteMetadata } from "@/lib/site-meta";
import { cleanUtm } from "@/lib/admin-insights";

/** Eine Adresse für Google: ?art=coach|selbst und Empfehlungsparameter zeigen per Canonical auf /registrieren. */
export const generateMetadata = (): Promise<Metadata> => siteMetadata("signup", "/registrieren");

export default async function RegisterPage({ searchParams }: PageProps<"/registrieren">) {
  const { t } = await getT();
  const sp = await searchParams;
  const rawNext = sp.next;
  const next = typeof rawNext === "string" ? rawNext : undefined;
  // Auswahl Coach/Selbst-Tracker nur bei aktivem Schalter und nicht über Einladungslinks (Kunden eines Coaches)
  const invited = Boolean(next?.startsWith("/einladung"));
  const supabase = await createClient();
  const offerSelfTracking = !invited && (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  // Empfehlung (Link /e/<code> oder ?ref=): nicht bei Einladungen von Kunden eines Coaches
  const referral = invited ? null : await activeReferral(sp.ref);
  // Google sperrt die Anmeldung in eingebetteten WebViews (iOS-App)
  const native = await isNativeAppRequest();
  const oauthProviders = parseProviders((await supabase.rpc("oauth_providers_enabled")).data).filter((p) => !(native && p === "google"));
  // Werbelinks (?utm_source=…): nur bereinigte Kurzwerte, gespeichert mit dem Konto (keine Cookies)
  const utm = invited ? undefined : { source: cleanUtm(sp.utm_source), medium: cleanUtm(sp.utm_medium), campaign: cleanUtm(sp.utm_campaign, 60) };
  return (
    <>
      <h1 className="text-xl font-semibold">{t(offerSelfTracking ? "auth.register.titleChoice" : "auth.register.title")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t(offerSelfTracking ? "auth.register.subtitleChoice" : "auth.register.subtitle")}</p>
      <ReferralNotice referral={referral} className="mb-5" />
      {!invited && <PromoBanner compact className="mb-5" />}
      <RegisterForm referralCode={referral?.code} next={next} offerSelfTracking={offerSelfTracking} initialType={sp.art === "selbst" ? "self" : "coach"} oauthProviders={oauthProviders} utm={utm} />
      <p className="mt-6 text-center text-sm text-fg-2">
        {t("auth.register.haveAccount")}{" "}
        <Link href="/login" className="text-gold underline underline-offset-2 hover:text-gold-light">{t("auth.login.submit")}</Link>
      </p>
    </>
  );
}
