import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/request";
import { SIGNUP_INTENT_COOKIE } from "@/lib/oauth";
import { getProfile, requireUser } from "@/server/auth";
import { activeReferral, ReferralNotice } from "@/components/growth/referral-notice";
import { pageMetadata } from "@/lib/page-meta";
import { CompleteSignupForm } from "./complete-form";

export const generateMetadata = () => pageMetadata("signupComplete", { robots: { index: false } });

/** Nach der ersten Anmeldung mit Google/Apple: Rechtstexte bestätigen und Kontoart wählen. */
export default async function CompleteSignupPage({ searchParams }: PageProps<"/registrieren/abschliessen">) {
  const user = await requireUser();
  const sp = await searchParams;
  const next = safeNext(sp.next, "/onboarding");
  const supabase = await createClient();
  if ((await supabase.rpc("my_signup_pending")).data !== true) redirect(next === "/app" ? "/onboarding" : next);

  const { t } = await getT();
  const invited = next.startsWith("/einladung");
  const offerSelfTracking = !invited && (await supabase.rpc("self_tracking_signup_enabled")).data === true;
  const referral = invited ? null : await activeReferral();
  const intent = (await cookies()).get(SIGNUP_INTENT_COOKIE)?.value;
  const profile = await getProfile();
  const meta = user.user_metadata as Record<string, unknown>;
  const suggestedName = [profile?.full_name, meta.full_name, meta.name].find((v): v is string => typeof v === "string" && v.trim().length > 0) ?? "";
  return (
    <>
      <h1 className="text-xl font-semibold">{t("auth.social.completeTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-fg-2">{t("auth.social.completeSubtitle", { email: user.email ?? "" })}</p>
      <ReferralNotice referral={referral} className="mb-5" />
      <CompleteSignupForm
        next={next}
        offerSelfTracking={offerSelfTracking}
        initialType={intent === "self" ? "self" : "coach"}
        defaultName={suggestedName.slice(0, 120)}
        referralCode={referral?.code}
      />
    </>
  );
}
