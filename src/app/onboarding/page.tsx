import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getProfile, requireUser } from "@/server/auth";
import { Logo } from "@/components/brand/logo";
import { OrgForm } from "./org-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("onboarding", { robots: { index: false } });

export default async function OnboardingPage() {
  await requireUser();
  if (await getActiveMembership("staff")) redirect("/app");
  // Neu über Google/Apple und Registrierung nicht abgeschlossen: erst Rechtstexte und Kontoart
  if ((await (await createClient()).rpc("my_signup_pending")).data === true) redirect("/registrieren/abschliessen");
  // Selbst-Tracker: persönlichen Bereich anlegen (idempotent) und direkt in die App.
  // Kein Org-Cookie nötig: ohne Auswahl gilt die einzige Kunden-Mitgliedschaft (Cookies sind im Rendern nicht setzbar).
  const profile = await getProfile();
  if (profile?.account_type === "self") {
    const supabase = await createClient();
    const { data: orgId, error } = await supabase.rpc("create_personal_workspace");
    if (!error && orgId) redirect("/kunde");
    throw new Error("personal_workspace_failed");
  }
  const { t } = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">
      <Logo className="mb-8" />
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <h1 className="text-xl font-semibold">{t("onboarding.title")}</h1>
        <p className="mb-6 mt-1 text-sm text-fg-2">{t("onboarding.subtitle")}</p>
        <OrgForm />
      </div>
    </main>
  );
}
